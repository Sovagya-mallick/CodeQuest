// The only place feature code gets UI components from (LLD section 13.2).
// Astryx is imported here and nowhere else (enforced by ESLint), so an Astryx
// breaking change, or a switch to another library, only touches this folder.
//
// Components are re-exported as-is until CodeQuest needs different defaults;
// then the re-export becomes a small wrapper component in this folder.

export { AlertDialog } from '@astryxdesign/core/AlertDialog';
export { Banner } from '@astryxdesign/core/Banner';
export { Button } from '@astryxdesign/core/Button';
export { Card } from '@astryxdesign/core/Card';
export { DateInput, type DateInputProps } from '@astryxdesign/core/DateInput';
export { Divider } from '@astryxdesign/core/Divider';
export { FileInput } from '@astryxdesign/core/FileInput';
export { FormLayout } from '@astryxdesign/core/FormLayout';
export { Heading } from '@astryxdesign/core/Heading';
export { HStack, VStack } from '@astryxdesign/core/Layout';
export { Link } from '@astryxdesign/core/Link';
export { ProgressBar } from '@astryxdesign/core/ProgressBar';
export { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
export { SelectableCard } from '@astryxdesign/core/SelectableCard';
export { SelectableCardGroup } from '@astryxdesign/core/SelectableCardGroup';
export { Spinner } from '@astryxdesign/core/Spinner';
export { Step, Stepper } from '@astryxdesign/core/Stepper';
export { Switch } from '@astryxdesign/core/Switch';
export { Tab, TabList } from '@astryxdesign/core/TabList';
export { Text } from '@astryxdesign/core/Text';
export { TextArea } from '@astryxdesign/core/TextArea';
export { TextInput } from '@astryxdesign/core/TextInput';
export { TimeInput, type ISOTimeString } from '@astryxdesign/core/TimeInput';

/** "YYYY-MM-DD", the value type of DateInput. */
export type ISODateString = NonNullable<
  import('@astryxdesign/core/DateInput').DateInputProps['value']
>;
