import PageSkeleton from "@/components/shared/PageSkeleton";

export default function CheckoutLoading() {
  return (
    <div className="min-h-screen bg-surface p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <PageSkeleton rows={5} />
      </div>
    </div>
  );
}
