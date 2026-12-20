"use client";

import { useParams, useSelectedLayoutSegment } from "next/navigation";
import { GroupLoading, MembersLoading, NewPollLoading } from "./_components/states";

/** Also for the pages below: the router shows it in their place until they come. */
export default function Loading() {
  const { groupId } = useParams<{ groupId: string }>();
  const page = useSelectedLayoutSegment();
  if (page === "members") return <MembersLoading groupId={groupId} />;
  if (page === "polls") return <NewPollLoading groupId={groupId} />;
  return <GroupLoading />;
}
