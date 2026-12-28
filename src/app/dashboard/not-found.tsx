import { NotFoundState } from '@/components/status-states';

export default function DashboardNotFound() {
  return (
    <div className='flex flex-1 items-center justify-center p-6'>
      <NotFoundState />
    </div>
  );
}
