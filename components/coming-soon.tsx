export function ComingSoon({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-primary bg-muted px-4 py-3" role="status">
        <p className="text-[12px] font-medium text-primary">Coming soon</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-foreground">{detail}</p>
      </div>
      {children}
    </div>
  );
}
