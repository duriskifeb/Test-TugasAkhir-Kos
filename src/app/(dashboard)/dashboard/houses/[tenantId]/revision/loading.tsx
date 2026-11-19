export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl px-2 pt-2 pb-10 sm:px-4 sm:pt-4 sm:pb-12">
      <div className="animate-pulse rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-orange-200 bg-orange-50 p-5 sm:p-8">
          <div className="h-7 w-56 rounded bg-orange-100" />
          <div className="mt-5 flex gap-2">
            <div className="h-7 flex-1 rounded bg-orange-100" />
            <div className="h-7 flex-1 rounded bg-gray-100" />
            <div className="h-7 flex-1 rounded bg-gray-100" />
          </div>
        </div>
        <div className="space-y-4 p-5 sm:p-8">
          <div className="h-12 rounded-lg bg-orange-50" />
          <div className="h-10 rounded bg-gray-100" />
          <div className="h-10 rounded bg-gray-100" />
          <div className="h-32 rounded bg-gray-100" />
        </div>
      </div>
      <p role="status" className="mt-4 text-center text-sm text-gray-500">
        Menyiapkan formulir perbaikan data kos...
      </p>
    </div>
  );
}
