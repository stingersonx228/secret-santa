import { Spinner } from "@/components/ui/Spinner";

export default function Loading() {
  return (
    <div className="flex items-center justify-center py-20">
      <Spinner className="text-pine" label="Загрузка…" />
    </div>
  );
}
