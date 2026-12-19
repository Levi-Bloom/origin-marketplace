import { EmptyState, Screen } from '@/components/ui';

// Milestone 2: new-listing wizard (photos → details → health docs → price).
export default function Sell() {
  return (
    <Screen>
      <EmptyState title="List an animal" message="Creating listings with photos is coming in the next update." />
    </Screen>
  );
}
