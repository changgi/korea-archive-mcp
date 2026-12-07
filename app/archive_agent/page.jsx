import { redirect } from 'next/navigation';

// The published network URL (spec §3.2) is this site's base plus the network name:
// /archive_agent. The artifact itself is /agent-manifest.json, so a person who opens the
// network URL lands on the page where the network runs.
export default function ArchiveAgentAlias() {
  redirect('/agentic-web');
}
