export default function Loading() {
  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="flex min-w-[220px] flex-col items-center rounded-2xl bg-white px-8 py-7 shadow-2xl">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-violet-100 border-t-violet-600" />
        <p className="mt-5 text-sm font-semibold text-slate-800">
          Загружаем страницу...
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Пожалуйста, подождите
        </p>
      </div>
    </div>
  );
}
