import ExamPackAdminPage from '@/app/dashboard/admin/exam-packs/page';

export default function ExamPackPreview() {
  return (
    <main className="min-h-screen bg-background">
      <p className="px-6 pt-6 text-xs font-medium text-primary">Rochford demo · Admin exam packs · /dashboard/admin/exam-packs</p>
      <ExamPackAdminPage />
    </main>
  );
}
