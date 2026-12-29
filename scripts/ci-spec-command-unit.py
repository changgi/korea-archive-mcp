#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ci-spec-command-unit.py — 게이트 스펙 명령이 셸을 거치지 않는지 확인한다.

결함(2026-12-18 정리): verify_doc_sync·e2e_gate·gate_selftest 가 스펙의 명령 문자열을
`shell=True` 로 넘겼다. 게이트는 기여자가 보낸 폴더(--root)를 대상으로도 돌고 `{tmp}`·`{py}`
치환값에는 경로가 들어가므로, 스펙 한 줄의 `;`·`$()`·백틱이 임의 명령 실행이 될 수 있었다(CWE-78).

여기서 확인하는 것
  1. 명령이 인자 목록으로 쪼개지는가 (`node scripts/measure-facts.mjs` → 2개)
  2. `{py}`·`{tmp}` 가 **쪼갠 뒤** 한 인자로 들어가는가 (경로에 공백이 있어도)
  3. 셸 문자(`;`·`|`·`$()`)가 든 명령은 `shell_ok` 없이 실행되지 않는가(ValueError)
  4. 정상 명령은 실제로 돌아 결과가 오는가
  5. 스펙이 `"shell": true` 를 적으면 파이프가 되는가(의도한 예외)

쓰는 법: python3 scripts/ci-spec-command-unit.py
종료코드: 실패 0.
"""

from __future__ import annotations

import importlib.util
import pathlib
import sys
import tempfile

SCRIPTS = pathlib.Path(__file__).resolve().parent
passed = failed = 0


def ok(label: str) -> None:
    global passed
    passed += 1
    print(f"  ✓ {label}")


def bad(label: str, why: str) -> None:
    global failed
    failed += 1
    print(f"  ✗ {label}\n      {why}")


def load(name: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def check(label: str, fn) -> None:
    try:
        fn()
        ok(label)
    except AssertionError as exc:
        bad(label, str(exc))
    except Exception as exc:  # noqa: BLE001 - 시험 실패로 보고한다
        bad(label, f"{type(exc).__name__}: {exc}")


def main() -> int:
    print("게이트 스펙 명령 — 셸 미경유 시험\n")
    mods = {name: load(name) for name in ("verify_doc_sync", "e2e_gate", "gate_selftest")}

    for name, mod in mods.items():
        def split_ok(mod=mod, name=name):
            argv = mod._spec_argv("node scripts/measure-facts.mjs")
            assert argv == ["node", "scripts/measure-facts.mjs"], f"{name}: {argv}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님

        check(f"{name} — 명령을 인자 목록으로 쪼갠다", split_ok)

        def py_token(mod=mod, name=name):
            weird = "/tmp/python with space/python"
            argv = mod._spec_argv("{py} -c print", None)
            assert argv[0] == sys.executable, f"{name}: {{py}} 치환 실패 {argv[:1]}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님
            # 경로에 공백·따옴표가 있어도 한 인자로 남는지 (모듈의 sys.executable 을 바꿔 확인)
            old = mod.sys.executable
            try:
                mod.sys.executable = weird
                argv = mod._spec_argv("{py} run.py")
                assert argv == [weird, "run.py"], f"{name}: {argv}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님
            finally:
                mod.sys.executable = old

        check(f"{name} — {{py}} 를 쪼갠 뒤 한 인자로 넣는다(공백 경로도)", py_token)

        def tmp_token(mod=mod, name=name):
            with tempfile.TemporaryDirectory() as d:
                p = pathlib.Path(d) / "a b"  # 공백 포함
                argv = mod._spec_argv("{tmp}/out.json", p)
                assert argv == [f"{p}/out.json"], f"{name}: {argv}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님

        check(f"{name} — {{tmp}} 도 한 인자로", tmp_token)

        def injection_blocked(mod=mod, name=name):
            with tempfile.TemporaryDirectory() as d:
                marker = pathlib.Path(d) / "pwned"
                try:
                    mod._run_spec(f"echo hi; touch {marker}", pathlib.Path(d), 30,
                                  capture_output=True, text=True)
                except ValueError:
                    pass
                else:
                    raise AssertionError(f"{name}: 셸 문자 명령이 그대로 실행됨")
                assert not marker.exists(), f"{name}: 주입이 실행되어 파일이 생김"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님
                # 파이프도 마찬가지
                try:
                    mod._run_spec("echo hi | cat", pathlib.Path(d), 30, capture_output=True, text=True)
                except ValueError:
                    pass
                else:
                    raise AssertionError(f"{name}: 파이프 명령이 통과함")

        check(f"{name} — 셸 문자·파이프는 shell_ok 없이 실행되지 않는다", injection_blocked)

        def real_run(mod=mod, name=name):
            with tempfile.TemporaryDirectory() as d:
                r = mod._run_spec("{py} -c \"print(6*7)\"", pathlib.Path(d), 60,
                                  capture_output=True, text=True)
                assert r.returncode == 0, f"{name}: rc={r.returncode} {r.stderr[:120]}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님
                assert r.stdout.strip() == "42", f"{name}: stdout={r.stdout!r}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님

        check(f"{name} — 정상 명령은 실제로 돌아 결과가 온다", real_run)

        def shell_exception(mod=mod, name=name):
            with tempfile.TemporaryDirectory() as d:
                r = mod._run_spec("echo hi | tr a-z A-Z", pathlib.Path(d), 60,
                                  shell_ok=True, capture_output=True, text=True)
                assert r.returncode == 0 and r.stdout.strip() == "HI", f"{name}: {r.stdout!r}"  # nextsast:ignore KR-GOV-KISA-4-03-ASSERT — CI 명령 치환 자체 시험 스크립트의 단정문 — 보안 assert 아님

        check(f"{name} — 스펙이 shell:true 면 파이프가 된다(의도한 예외)", shell_exception)

    print(f"\n결과: 통과 {passed} · 실패 {failed}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
