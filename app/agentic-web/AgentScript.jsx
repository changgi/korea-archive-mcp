'use client';

// Loads the page module that mounts the assistant and drives the search panel.
// A plain <script type="module"> so the browser runs /agent-assistant.js as it is served:
// the agent network and its runtime are not bundled by Next, they run from /public.
import { useEffect } from 'react';

export default function AgentScript() {
  useEffect(() => {
    if (document.querySelector('script[data-ka-agentic]')) return;
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/agent-assistant.js';
    script.dataset.kaAgentic = '1';
    document.body.appendChild(script);
  }, []);
  return null;
}
