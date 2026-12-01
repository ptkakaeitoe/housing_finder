"use client";

// The student's current viewing for a home, if any: a pending request, or an accepted one
// whose time hasn't passed. Mirrors the database rule that allows only one at a time.
export async function findActiveViewing(client, listingId, studentId) {
  const { data } = await client.from("viewing_requests")
    .select("id,status,preferred_at")
    .eq("listing_id", listingId).eq("student_id", studentId)
    .or(`status.eq.pending,and(status.eq.accepted,preferred_at.gt.${new Date().toISOString()})`)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}

// Where the student should go for an existing viewing: the chat once accepted, else their list.
export const activeViewingHref = (viewing) => viewing.status === "accepted" ? `/viewings/${viewing.id}/chat` : "/appointments";
