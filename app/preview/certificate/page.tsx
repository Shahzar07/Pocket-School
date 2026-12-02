import { CertificateDocument } from '@/components/certificate-document';
import { CredentialPanel } from '@/components/credentials/credential-panel';
import type { CertificateFace } from '@/lib/certificates';

const sample: CertificateFace = {
  id: '11111111-2222-4333-8444-555555555555',
  studentName: 'Aisha Rahman',
  courseTitle: 'Biology',
  moduleTitle: 'Cells and organisation',
  moduleId: 'module-cells',
  courseId: 'course-biology',
  issuedAt: '2026-10-15T12:00:00.000Z',
  issuedByName: 'Poket School',
  status: 'valid',
  studentNumber: 'PS-K7NP-4R2C',
};

/** Sample certificate for review. It is not a live record and is not written to Firestore. */
export default function PreviewCertificatePage() {
  return (
    <main className="min-h-screen bg-muted px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-4">
        <p className="text-center text-[12px] font-medium text-primary">Preview</p>
        <h1 className="text-center font-heading text-3xl text-foreground">Module certificate</h1>
        <CertificateDocument certificate={sample} />
        <CredentialPanel id={sample.id} />
      </div>
    </main>
  );
}
