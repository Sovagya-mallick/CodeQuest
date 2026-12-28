import { Pip } from '@/components/pip/Pip';
import { Card, Heading, Text, VStack } from '@/components/ui';
import { LandingCta } from '@/features/landing/LandingCta';

const STEPS = [
  {
    icon: '🎯',
    title: 'Tell Pip what to learn',
    body: 'Any subject: Python, organic chemistry, Spanish verbs, system design. Add your goal, level and daily time.',
  },
  {
    icon: '🤖',
    title: 'Let your AI write the roadmap',
    body: 'Copy the ready-made prompt into ChatGPT, Claude or Gemini. Upload the CSV it writes, or paste it in.',
  },
  {
    icon: '🦊',
    title: 'Learn a little every day',
    body: 'Short lessons on a winding path. Keep your streak, earn XP and crowns, and pass a checkpoint to open each unit.',
  },
];

const FEATURES = [
  {
    icon: '🃏',
    title: 'Five kinds of cards',
    body: 'Notes, multiple choice, true or false, fill in the blank and flashcards.',
  },
  {
    icon: '🔁',
    title: 'Mistakes come back',
    body: 'Get one wrong and it returns at the end of the lesson, so it sticks.',
  },
  {
    icon: '🔥',
    title: 'Streaks and a daily goal',
    body: 'Set your daily XP goal and watch your activity calendar fill up.',
  },
  {
    icon: '👑',
    title: 'Crowns and checkpoints',
    body: 'Replay lessons on later days for crowns. Checkpoints test a whole unit.',
  },
  {
    icon: '🛠️',
    title: 'Fix-it help for bad CSVs',
    body: 'Every problem in the file is listed, with a prompt that asks the AI to fix it.',
  },
  {
    icon: '🔒',
    title: 'Your paths stay yours',
    body: 'Paths are private. No ads, nothing to buy.',
  },
];

const FAQ = [
  {
    q: 'Is it free?',
    a: 'Yes. There is nothing to buy. You use your own ChatGPT, Claude or Gemini account to write the roadmap.',
  },
  {
    q: 'What if the AI makes a mistake in the CSV?',
    a: 'CodeQuest checks every row before building your path. It lists each problem with its row number and gives you a short prompt that asks the AI to fix exactly those rows.',
  },
  {
    q: 'Is it only for coding?',
    a: 'No. Anything an AI can write good questions about works: languages, science, history, exams, interview prep.',
  },
  {
    q: 'Can I install it on my phone?',
    a: 'Yes. Open CodeQuest in your browser and choose “Add to Home Screen” or “Install”. Lessons need an internet connection.',
  },
];

const SAMPLE = `topic_no,topic,subtopic_no,subtopic,section_no,section,item_type,question,…,answer
1,Arrays,1,Basics,1,What is an array,note,Arrays in one line,…,"Elements sit side by side in memory."
1,Arrays,1,Basics,1,What is an array,mcq,Time to access arr[i]?,O(1),O(log n),O(n),…,A`;

/** A static preview of a lesson card, drawn with the same tokens as the player. */
function LessonPreview() {
  return (
    <div
      aria-hidden
      className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-surface p-5 shadow-[0_6px_0_var(--color-shadow)]"
    >
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full w-3/5 rounded-full bg-green-vivid" />
      </div>
      <p className="text-lg font-semibold text-primary">Time to access arr[i]?</p>
      {['O(1)', 'O(log n)', 'O(n)'].map((o, i) => (
        <div
          key={o}
          className={`rounded-xl border-2 px-4 py-2.5 text-sm ${
            i === 0
              ? 'border-blue-ring bg-blue-subtle text-text-blue'
              : 'border-border text-primary'
          }`}
        >
          {o}
        </div>
      ))}
      <div className="flex items-center gap-2 rounded-xl bg-green-subtle px-4 py-3 text-sm font-semibold text-text-green">
        <span className="flex size-6 items-center justify-center rounded-full bg-green-vivid text-on-dark">
          ✓
        </span>
        Correct! +15 XP
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen bg-body px-4">
      <div className="mx-auto flex max-w-5xl flex-col gap-20 py-14 sm:py-20">
        {/* Hero */}
        <section className="grid items-center gap-10 md:grid-cols-[1.2fr_1fr]">
          <VStack gap={5}>
            <Pip size="lg" mood="wave" message="Hi, I’m Pip! What do you want to learn?" />
            <h1 className="text-4xl leading-tight font-bold tracking-tight text-primary sm:text-5xl">
              Learn anything, one quest at a time.
            </h1>
            <p className="max-w-xl text-lg text-secondary">
              CodeQuest turns any subject into a path of bite-sized daily lessons, built from a
              roadmap your favourite AI writes for you in a minute.
            </p>
            <LandingCta />
            <p className="text-sm text-secondary">
              Free · Works with ChatGPT, Claude or Gemini · Installs on your phone
            </p>
          </VStack>
          <LessonPreview />
        </section>

        {/* How it works */}
        <section aria-labelledby="how" className="flex flex-col gap-6">
          <Heading level={2}>
            <span id="how">How it works</span>
          </Heading>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <Card padding={5}>
                  <VStack gap={2}>
                    <span aria-hidden className="text-3xl">
                      {step.icon}
                    </span>
                    <Heading level={3}>{`${i + 1}. ${step.title}`}</Heading>
                    <Text type="supporting" color="secondary">
                      {step.body}
                    </Text>
                  </VStack>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section aria-labelledby="features" className="flex flex-col gap-6">
          <Heading level={2}>
            <span id="features">Built to make it stick</span>
          </Heading>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="flex gap-3 rounded-xl border border-border bg-surface p-4"
              >
                <span aria-hidden className="text-2xl">
                  {f.icon}
                </span>
                <div className="flex flex-col gap-1">
                  <p className="font-semibold text-primary">{f.title}</p>
                  <p className="text-sm text-secondary">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* The CSV */}
        <section aria-labelledby="csv" className="grid items-center gap-6 md:grid-cols-2">
          <VStack gap={3}>
            <Heading level={2}>
              <span id="csv">Your roadmap is just a CSV</span>
            </Heading>
            <Text type="body" color="secondary">
              Topics, subtopics and sections, each with a short note and a handful of questions. The
              prompt tells the AI exactly how to write it, sized to your daily time and target date.
            </Text>
          </VStack>
          <pre className="overflow-x-auto rounded-xl border border-border bg-surface p-4 text-xs leading-relaxed text-primary">
            <code>{SAMPLE}</code>
          </pre>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq" className="flex flex-col gap-4">
          <Heading level={2}>
            <span id="faq">Questions</span>
          </Heading>
          <div className="flex flex-col gap-2">
            {FAQ.map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-border bg-surface px-4 py-3"
              >
                <summary className="cursor-pointer font-semibold text-primary marker:text-secondary">
                  {item.q}
                </summary>
                <p className="pt-2 text-sm text-secondary">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing call to action */}
        <section className="flex flex-col items-center gap-5 rounded-2xl bg-orange-subtle px-6 py-10 text-center">
          <Pip size="lg" mood="cheer" />
          <h2 className="text-2xl font-bold text-primary">
            Your first lesson is five minutes away.
          </h2>
          <LandingCta />
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-sm text-secondary">
          <span>© {new Date().getFullYear()} CodeQuest</span>
          <span>Made for curious people, with Pip the fox 🦊</span>
        </footer>
      </div>
    </main>
  );
}
