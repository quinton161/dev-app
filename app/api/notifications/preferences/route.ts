import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import {
  notificationCategories,
  updateNotificationPreference,
} from "@/src/lib/notifications";

const schema = z.object({
  mutedCategories: z.array(z.enum(notificationCategories)).max(6),
  emailEnabled: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = schema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose which notification categories to mute." },
      { status: 400 },
    );
  }

  try {
    const preference = await updateNotificationPreference(
      session.user.id,
      validation.data.mutedCategories,
      validation.data.emailEnabled ?? false,
    );

    return NextResponse.json({
      message:
        preference.mutedCategories.length === 0
          ? "All notification categories are on."
          : "Notification preferences saved.",
      mutedCategories: preference.mutedCategories,
    });
  } catch (error) {
    console.error("Notification preference error:", error);
    return NextResponse.json(
      { message: "Unable to save notification preferences." },
      { status: 500 },
    );
  }
}
