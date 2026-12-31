import { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-8">
      <div className="max-w-2xl min-w-0 flex-1">
        <h1 className="text-page-title font-bold text-foreground break-words">
          {title}
        </h1>
        {description && (
          <p className="text-primary-body text-muted-foreground mt-2">
            {description}
          </p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </header>
  );
}
