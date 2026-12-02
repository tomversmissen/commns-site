import { t } from "../strings";

export function TodaySkeleton() {
  return (
    <div class="screen" aria-busy="true" aria-label="Laden">
      <div class="sk sk-line" style={{ width: "30%" }} />
      <div class="sk sk-hero" />
      <div class="sk sk-line" style={{ width: "55%" }} />
      <div class="sk sk-bar" />
      <div class="sk sk-card" />
      <div class="sk sk-card short" />
    </div>
  );
}

export function ErrorState({ onRetry, message = t.errors.loadFailed }: { onRetry?: () => void; message?: string }) {
  return (
    <div class="screen state" role="alert">
      <p class="state-text">{message}</p>
      {onRetry && (
        <button type="button" class="btn-ghost" onClick={onRetry}>
          {t.errors.retry}
        </button>
      )}
    </div>
  );
}

export function Placeholder() {
  return (
    <div class="screen state">
      <p class="lbl">{t.placeholder.title}</p>
      <p class="state-text">{t.placeholder.body}</p>
    </div>
  );
}
