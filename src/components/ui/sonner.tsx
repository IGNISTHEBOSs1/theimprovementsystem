import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="top-center"
      className="toaster group"
      offset={{ top: "16px", left: "16px", right: "16px" }}
      mobileOffset={{
        top: "calc(12px + env(safe-area-inset-top, 0px))",
        left: "16px",
        right: "16px",
      }}
      toastOptions={{
        classNames: {
          toast:
            "group toast data-[styled=true]:bg-card data-[styled=true]:text-foreground data-[styled=true]:border data-[styled=true]:border-border data-[styled=true]:rounded-[20px] data-[styled=true]:shadow-elevated data-[styled=false]:bg-transparent data-[styled=false]:border-0 data-[styled=false]:p-0 data-[styled=false]:shadow-none data-[styled=false]:w-full data-[styled=false]:flex data-[styled=false]:justify-center",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-[12px] group-[.toast]:font-semibold",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-foreground group-[.toast]:rounded-[12px]",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
