interface RolePlaceholderProps {
  title: string;
  description: string;
}

/**
 * Temporary landing panel for role dashboards until each dashboard feature
 * day replaces it with real summary cards and activity.
 */
export function RolePlaceholder({ title, description }: RolePlaceholderProps) {
  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </section>
  );
}
