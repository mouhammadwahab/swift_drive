'use client';

import { Suspense } from 'react';
import ShowroomBookingsContent from './ShowroomBookingsContent';

export default function ShowroomBookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-24 bg-slate-50 min-h-[calc(100vh-4rem)]">
          <div className="h-10 w-10 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ShowroomBookingsContent />
    </Suspense>
  );
}
