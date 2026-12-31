import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Compass, ArrowRight, CheckSquare, User, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

const NotFound = () => {
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    console.error("404 Error: Non-existent route requested:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4 sm:p-6 bg-background text-foreground relative overflow-x-clip">
      <main
        className="w-full max-w-md rounded-[20px] border border-border bg-card p-6 sm:p-8 text-left space-y-6 relative overflow-hidden"
        aria-labelledby="not-found-heading"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[12px] border border-border bg-muted text-[13px] font-medium text-muted-foreground whitespace-nowrap">
          <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
          <span>404 · Page Not Found</span>
        </div>

        <div className="size-14 rounded-[12px] border border-border bg-muted flex items-center justify-center text-kinetic-ink">
          <Compass className="size-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 id="not-found-heading" className="text-page-title font-bold text-foreground">
            Destination unavailable.
          </h1>
          <p className="text-primary-desc sm:text-primary-body text-muted-foreground">
            The link you followed doesn't exist or may have been moved. Let's get you back to your personal progress.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          <Button asChild size="default" className="w-full min-h-[44px] rounded-[12px] font-semibold text-cta gap-2 bg-primary text-primary-foreground hover:bg-primary-hover active:scale-[0.98] whitespace-nowrap">
            <Link to="/">
              <span>{user ? "Return to Home" : "Return to Overview"}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </Button>

          {user ? (
            <div className="pt-2 border-t border-border/60">
              <span className="text-[13px] font-medium text-muted-foreground block mb-2">
                Quick shortcuts
              </span>
              <div className="flex flex-wrap items-center justify-start gap-2 text-[13px]">
                <Button variant="outline" size="sm" asChild className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] gap-1.5 text-foreground whitespace-nowrap">
                  <Link to="/quests">
                    <CheckSquare className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>Tasks</span>
                    <ArrowRight className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] gap-1.5 text-foreground whitespace-nowrap">
                  <Link to="/journey">
                    <Compass className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>Pace</span>
                    <ArrowRight className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] gap-1.5 text-foreground whitespace-nowrap">
                  <Link to="/profile">
                    <User className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>Profile</span>
                    <ArrowRight className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-border/60">
              <Button variant="outline" size="sm" asChild className="w-full min-h-[44px] px-4 rounded-[12px] text-[13px] gap-2 text-foreground whitespace-nowrap">
                <Link to="/auth">
                  <LogIn className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Log in to your account</span>
                  <ArrowRight className="size-3.5 text-muted-foreground ml-auto shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default NotFound;
