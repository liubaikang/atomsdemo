import { useState, type KeyboardEvent } from 'react';
import { ArrowUp, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  onSubmit: (prompt: string) => void | Promise<void>;
  busy?: boolean;
  placeholder?: string;
  chips?: string[];
  className?: string;
  value?: string;
  onChange?: (value: string) => void;
  rows?: number;
  autoFocus?: boolean;
}

/** Elevated prompt card shared by the hero, the closing CTA and the workspace chat. */
export default function PromptComposer({
  onSubmit,
  busy = false,
  placeholder = '描述你想做的应用，例如：做一个带统计的番茄钟…',
  chips,
  className,
  value,
  onChange,
  rows = 3,
  autoFocus,
}: Props) {
  const [inner, setInner] = useState('');
  const text = value ?? inner;
  const setText = onChange ?? setInner;
  const [hint, setHint] = useState('');

  const submit = async () => {
    if (busy) return;
    if (!text.trim()) {
      setHint('先写一句你想做的应用吧');
      return;
    }
    setHint('');
    await onSubmit(text.trim());
    if (value === undefined) setInner('');
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  return (
    <div
      className={cn(
        'rounded-3xl border border-border/70 bg-card p-4 text-left text-card-foreground shadow-xl transition-shadow focus-within:ring-2 focus-within:ring-ring/60',
        className,
      )}
    >
      <label htmlFor="prompt-input" className="sr-only">
        描述你的应用需求
      </label>
      <textarea
        id="prompt-input"
        value={text}
        rows={rows}
        autoFocus={autoFocus}
        onChange={(e) => {
          setText(e.target.value);
          if (hint) setHint('');
        }}
        onKeyDown={onKey}
        placeholder={placeholder}
        disabled={busy}
        className="w-full resize-none bg-transparent px-1 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
      />
      <div className="mt-2 flex items-center gap-2">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {chips?.map((chip) => (
            <span key={chip} className="rounded-full border bg-background/70 px-2.5 py-1 text-xs text-muted-foreground">
              {chip}
            </span>
          ))}
        </div>
        <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">Enter 发送 · Shift+Enter 换行</span>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          aria-label="发送需求"
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowUp className="h-4 w-4" aria-hidden />}
          <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-accent" aria-hidden />
        </button>
      </div>
      {hint && (
        <p className="mt-2 px-1 text-xs text-destructive" role="alert">
          {hint}
        </p>
      )}
    </div>
  );
}
