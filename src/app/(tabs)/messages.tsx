import { EmptyState, Screen } from '@/components/ui';

// Milestone 4: conversations list and realtime chat.
export default function Messages() {
  return (
    <Screen>
      <EmptyState title="No messages yet" message="Conversations with buyers and sellers will appear here." />
    </Screen>
  );
}
