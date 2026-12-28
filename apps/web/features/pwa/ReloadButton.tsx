'use client';

import { Button } from '@/components/ui';

export function ReloadButton() {
  return <Button label="Try again" variant="primary" onClick={() => location.reload()} />;
}
