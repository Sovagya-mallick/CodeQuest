import { Pip } from '@/components/pip/Pip';
import { Button, Card, Heading, HStack, Text, VStack } from '@/components/ui';

const STEPS = [
  {
    title: '1. Tell us what to learn',
    body: 'Pick any subject, your goal, your level and how much time you have each day.',
  },
  {
    title: '2. Let AI build your roadmap',
    body: 'Copy our ready-made prompt into ChatGPT, Claude or Gemini and upload the CSV it creates.',
  },
  {
    title: '3. Learn a little every day',
    body: 'Short lessons, streaks, XP, puzzles and reviews, with Pip the fox cheering you on.',
  },
];

// A Server Component that renders Astryx components: part of the step 1 spike
// (checks that Astryx works with React Server Components).
export default function HomePage() {
  return (
    <main className="min-h-screen bg-body px-4 py-16">
      <div className="mx-auto max-w-3xl">
        <VStack gap={10}>
          <VStack gap={4}>
            <Pip size="lg" />
            <Heading level={1}>Learn anything, one quest at a time.</Heading>
            <Text type="body" color="secondary">
              CodeQuest turns any subject into a Duolingo-style path of bite-sized lessons, built
              from a roadmap your favourite AI writes for you.
            </Text>
            <HStack gap={3}>
              <Button label="Get started" variant="primary" href="/signup" />
              <Button label="I already have an account" variant="secondary" href="/login" />
            </HStack>
          </VStack>

          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step) => (
              <Card key={step.title} padding={5}>
                <VStack gap={2}>
                  <Heading level={3}>{step.title}</Heading>
                  <Text type="supporting" color="secondary">
                    {step.body}
                  </Text>
                </VStack>
              </Card>
            ))}
          </div>
        </VStack>
      </div>
    </main>
  );
}
