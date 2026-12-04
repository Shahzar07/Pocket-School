import { redirect } from 'next/navigation';

// The shelf now lives on the Reads home page.
export default function ArchivePage() {
  redirect('/reads');
}
