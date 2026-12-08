"use client";

const MAX_LENGTH = 300;

/** Input of the "Hỏi AI" search mode. */
export default function AiSearchPanel({
  dict,
  value,
  setValue,
  loading,
  onSubmit,
}: {
  dict: any;
  value: string;
  setValue: (v: string) => void;
  loading: boolean;
  onSubmit: () => void;
}) {
  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <textarea
        value={value}
        maxLength={MAX_LENGTH}
        rows={3}
        placeholder={dict.ai_placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          // Enter: search; Shift+Enter: new line. Not while an IME is composing.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onSubmit();
        }}
        className="w-full resize-none bg-white dark:bg-stone-800 border-2 border-stone-200 dark:border-stone-700 rounded-sm px-4 py-2 focus:outline-none focus:border-viet-red transition-colors text-sm shadow-sm font-medium"
      />
      <div className="flex items-start justify-between gap-3 mt-1">
        <p className="text-[10px] text-stone-400 dark:text-stone-500 italic leading-snug">{dict.ai_privacy}</p>
        <span className="text-[10px] text-stone-400 tabular-nums shrink-0">
          {value.length}/{MAX_LENGTH}
        </span>
      </div>
      <button
        type="submit"
        disabled={loading || value.trim().length < 2}
        className="btn mt-3 w-full bg-stone-900 dark:bg-stone-700 text-white py-3 hover:bg-viet-red dark:hover:bg-viet-red disabled:opacity-50 disabled:hover:bg-stone-900 transition-all font-extrabold uppercase tracking-widest text-[10px]"
      >
        {loading ? dict.ai_loading : `✦ ${dict.ai_submit}`}
      </button>
    </form>
  );
}
