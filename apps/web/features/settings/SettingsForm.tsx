'use client';

import {
  DAILY_GOALS_XP,
  type DailyGoalXp,
  type Me,
  type UpdateMeRequest,
  updateMeRequestSchema,
} from '@codequest/shared';
import { useState, useSyncExternalStore } from 'react';
import {
  Banner,
  Button,
  Card,
  Divider,
  FormLayout,
  Heading,
  type ISOTimeString,
  HStack,
  SegmentedControl,
  SegmentedControlItem,
  Switch,
  Text,
  TextInput,
  TimeInput,
  VStack,
} from '@/components/ui';
import { useAppearance } from '@/app/providers';
import { useAuth } from '@/features/auth/AuthProvider';
import { describeError, fieldStatus } from '@/features/auth/form-errors';
import { VerifyEmailBanner } from '@/features/auth/VerifyEmailBanner';
import { api } from '@/lib/api';
import { type Appearance } from '@/lib/appearance';
import { browserTimeZone } from '@/lib/timezone';

const GOAL_NAMES: Record<DailyGoalXp, string> = {
  10: 'Casual',
  20: 'Regular',
  50: 'Serious',
  100: 'Insane',
};

const noopSubscribe = () => () => {};

interface Draft {
  name: string;
  timezone: string;
  dailyGoalXp: DailyGoalXp;
  reminderTime: ISOTimeString | undefined;
  heartsEnabled: boolean;
}

const draftFrom = (user: Me): Draft => ({
  name: user.name,
  timezone: user.timezone,
  dailyGoalXp: user.dailyGoalXp,
  reminderTime: (user.reminderTime ?? undefined) as ISOTimeString | undefined,
  heartsEnabled: user.heartsEnabled,
});

/** Only the fields that changed, so an unchanged time zone doesn't hit the once-a-day rule. */
function changes(user: Me, draft: Draft): UpdateMeRequest {
  const patch: UpdateMeRequest = {};
  if (draft.name.trim() !== user.name) patch.name = draft.name;
  if (draft.timezone !== user.timezone) patch.timezone = draft.timezone;
  if (draft.dailyGoalXp !== user.dailyGoalXp) patch.dailyGoalXp = draft.dailyGoalXp;
  const reminder = draft.reminderTime?.slice(0, 5) ?? null;
  if (reminder !== user.reminderTime) patch.reminderTime = reminder;
  if (draft.heartsEnabled !== user.heartsEnabled) patch.heartsEnabled = draft.heartsEnabled;
  return patch;
}

/** Settings screen (LLD section 13.1). Rendered inside RequireAuth. */
export function SettingsForm() {
  const { user, setUser, logout } = useAuth();
  if (!user) return null;
  // Remount when the saved user changes, so the draft starts from the saved values.
  return <SettingsFormInner key={user.id} user={user} setUser={setUser} logout={logout} />;
}

function SettingsFormInner({
  user,
  setUser,
  logout,
}: {
  user: Me;
  setUser: (user: Me) => void;
  logout: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(user));
  const [nameError, setNameError] = useState<string | undefined>();
  const [banner, setBanner] = useState<{ status: 'success' | 'error'; title: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const { appearance, setAppearance } = useAppearance();

  // Browser-only value: empty during server rendering, the real zone after hydration.
  const detectedZone = useSyncExternalStore(noopSubscribe, browserTimeZone, () => '');

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setBanner(null);
  };

  const patch = changes(user, draft);
  const dirty = Object.keys(patch).length > 0;

  async function save() {
    const parsed = updateMeRequestSchema.safeParse(patch);
    if (!parsed.success) {
      const nameIssue = parsed.error.issues.find((i) => i.path[0] === 'name');
      setNameError(nameIssue?.message);
      setBanner({ status: 'error', title: parsed.error.issues[0]?.message ?? 'Check the form.' });
      return;
    }
    setNameError(undefined);
    setSaving(true);
    try {
      const updated = await api<Me>('/me', { method: 'PATCH', body: parsed.data });
      setUser(updated);
      setDraft(draftFrom(updated));
      setBanner({ status: 'success', title: 'Settings saved' });
    } catch (error) {
      const { fields, form } = describeError<'name'>(error);
      setNameError(fields.name);
      setBanner({ status: 'error', title: form ?? 'Check the highlighted fields.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <VStack gap={6}>
      <HStack gap={3} justify="between" align="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Settings</Heading>
          <Text type="body" color="secondary">
            Your profile, daily goal and reminders.
          </Text>
        </VStack>
        <Button label="Back to learning" variant="ghost" href="/learn" />
      </HStack>

      <VerifyEmailBanner />
      {banner && (
        <Banner
          status={banner.status}
          title={banner.title}
          isDismissable
          onDismiss={() => setBanner(null)}
        />
      )}

      <Card padding={6}>
        <FormLayout>
          <Heading level={2}>Profile</Heading>
          <TextInput
            label="Display name"
            placeholder="How Pip should call you"
            autoComplete="name"
            value={draft.name}
            onChange={(value) => update('name', value)}
            status={fieldStatus(nameError)}
          />
          <TextInput label="Email" value={user.email} isReadOnly />
          <VStack gap={2}>
            <TextInput
              label="Time zone"
              description="Streaks follow your local day. You can change it once a day."
              value={draft.timezone}
              isReadOnly
            />
            {detectedZone && detectedZone !== draft.timezone ? (
              <HStack gap={2} align="center" wrap="wrap">
                <Text type="supporting" color="secondary">
                  Your device says {detectedZone}.
                </Text>
                <Button
                  label={`Use ${detectedZone}`}
                  variant="secondary"
                  size="sm"
                  onClick={() => update('timezone', detectedZone)}
                />
              </HStack>
            ) : null}
          </VStack>
        </FormLayout>
      </Card>

      <Card padding={6}>
        <VStack gap={5}>
          <Heading level={2}>Learning</Heading>
          <VStack gap={2}>
            <Text type="label">Daily goal</Text>
            <SegmentedControl
              label="Daily goal"
              layout="fill"
              value={String(draft.dailyGoalXp)}
              onChange={(value) => update('dailyGoalXp', Number(value) as DailyGoalXp)}
            >
              {DAILY_GOALS_XP.map((xp) => (
                <SegmentedControlItem
                  key={xp}
                  value={String(xp)}
                  label={`${GOAL_NAMES[xp]} · ${xp} XP`}
                />
              ))}
            </SegmentedControl>
          </VStack>
          <Divider />
          <TimeInput
            label="Daily reminder"
            description="Pip reminds you at this time if you have not practised yet."
            value={draft.reminderTime}
            onChange={(value) => update('reminderTime', value)}
            hasClear
          />
          <Divider />
          <Switch
            label="Hearts"
            description="Lose a heart for each wrong answer; they refill over time. Off by default."
            value={draft.heartsEnabled}
            onChange={(checked) => update('heartsEnabled', checked)}
            labelSpacing="spread"
          />
        </VStack>
      </Card>

      <Card padding={6}>
        <VStack gap={3}>
          <Heading level={2}>Appearance</Heading>
          <Text type="supporting" color="secondary">
            Saved on this device.
          </Text>
          <SegmentedControl
            label="Appearance"
            value={appearance}
            onChange={(value) => setAppearance(value as Appearance)}
          >
            <SegmentedControlItem value="system" label="System" />
            <SegmentedControlItem value="light" label="Light" />
            <SegmentedControlItem value="dark" label="Dark" />
          </SegmentedControl>
        </VStack>
      </Card>

      <HStack gap={3} justify="between" wrap="wrap">
        <Button
          label="Save changes"
          variant="primary"
          isDisabled={!dirty}
          isLoading={saving}
          onClick={() => void save()}
        />
        <Button label="Log out" variant="secondary" onClick={() => void logout()} />
      </HStack>
    </VStack>
  );
}
