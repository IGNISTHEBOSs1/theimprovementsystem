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
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-[1.15]">
          {title}
        </h1>
        {description && (
          <p className="text-[15px] text-muted-foreground mt-2 leading-[1.45]">
            {description}
          </p>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </header>
  );
}
