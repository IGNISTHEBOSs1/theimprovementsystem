import { toast as sonnerToast } from "sonner";
import { TaskNotification } from "@/components/ui/task-notification";
import { toast } from "@/hooks/use-toast";
import { triggerHaptic } from "@/lib/haptics";

export const COMPLETION_UNDO_WINDOW_MS = 5000;

export interface ToastActionDescriptor {
  title: string;
  description: string;
  duration: number;
  questId: string;
  dayKey?: string;
}

export interface ExecuteCompletionWithUndoParams {
  questId: string;
  questTitle?: string;
  dayKey?: string;
  completeQuest: (
    questId: string,
    opts?: { flushNow?: boolean; dayKeyOverride?: string },
  ) => Promise<{ error: unknown }>;
  undoCompletion: (
    questId: string,
    dayKey?: string,
  ) => Promise<{ error: unknown }>;
  onError?: (error: unknown) => void;
  showUndoToast?: (descriptor: ToastActionDescriptor, onUndo: () => void) => void;
  onUndoError?: () => void;
}

function defaultShowUndoToast(
  descriptor: ToastActionDescriptor,
  onUndo: () => void,
) {
  sonnerToast.custom(
    (toastId) => (
      <TaskNotification
        taskName={descriptor.description}
        onUndo={() => {
          sonnerToast.dismiss(toastId);
          onUndo();
        }}
      />
    ),
    {
      duration: descriptor.duration,
      position: "top-center",
      unstyled: true,
    },
  );
}

function defaultOnUndoError() {
  toast({
    title: "Could not undo completion",
    description: "Please try again.",
    variant: "destructive",
  });
}

/**
 * Completes a task and exposes a 5-second undo toast backed by undoCompletion.
 * Guards against duplicate undo clicks and skips the toast when completion fails.
 */
export async function executeCompletionWithUndo({
  questId,
  questTitle,
  dayKey,
  completeQuest,
  undoCompletion,
  onError,
  showUndoToast = defaultShowUndoToast,
  onUndoError = defaultOnUndoError,
}: ExecuteCompletionWithUndoParams): Promise<boolean> {
  const result = await completeQuest(questId);
  if (result?.error) {
    onError?.(result.error);
    return false;
  }

  const label = questTitle?.trim() || "Task";
  let undone = false;

  const handleUndo = () => {
    if (undone) return;
    undone = true;
    void triggerHaptic("light");
    void undoCompletion(questId, dayKey)
      .then((res) => {
        if (res?.error) {
          undone = false;
          onUndoError();
        }
      })
      .catch(() => {
        undone = false;
        onUndoError();
      });
  };

  showUndoToast(
    {
      title: "Done for today",
      description: label,
      duration: COMPLETION_UNDO_WINDOW_MS,
      questId,
      dayKey,
    },
    handleUndo,
  );

  return true;
}

export function showRescheduleUndoNotification(params: {
  questTitle?: string;
  destinationLabel: string;
  onUndo: () => Promise<void> | void;
}): void {
  let undone = false;
  const label = params.questTitle?.trim() || "Routine";

  sonnerToast.custom(
    (toastId) => (
      <TaskNotification
        variant="reschedule"
        statusLabel={`Moved to ${params.destinationLabel}`}
        taskName={label}
        onUndo={() => {
          if (undone) return;
          undone = true;
          sonnerToast.dismiss(toastId);
          void triggerHaptic("light");
          void params.onUndo();
        }}
      />
    ),
    {
      duration: COMPLETION_UNDO_WINDOW_MS,
      position: "top-center",
      unstyled: true,
    },
  );
}
