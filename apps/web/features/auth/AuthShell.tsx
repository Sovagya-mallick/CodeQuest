import { Pip } from '@/components/pip/Pip';
import { Card, Heading, Text, VStack } from '@/components/ui';

/** Centered card layout shared by the sign-in screens. */
export function AuthShell({
  title,
  subtitle,
  pipMessage,
  children,
}: {
  title: string;
  subtitle?: string;
  pipMessage?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-start justify-center bg-body px-4 py-12 sm:items-center">
      <div className="w-full max-w-md">
        <VStack gap={6}>
          <Pip size="md" message={pipMessage} />
          <Card padding={6}>
            <VStack gap={5}>
              <VStack gap={1}>
                <Heading level={1}>{title}</Heading>
                {subtitle ? (
                  <Text type="body" color="secondary">
                    {subtitle}
                  </Text>
                ) : null}
              </VStack>
              {children}
            </VStack>
          </Card>
        </VStack>
      </div>
    </main>
  );
}

export function FullPageSpinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-body" aria-busy>
      <Text type="body" color="secondary">
        {label}
      </Text>
    </main>
  );
}
