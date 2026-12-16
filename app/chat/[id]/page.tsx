import ChatClient from "@/components/ChatClient";

export default async function ChatPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ embed?: string }> }) {
  const { id } = await params;
  const { embed } = await searchParams;
  return <ChatClient shopId={id} embed={embed === "1"} />;
}
