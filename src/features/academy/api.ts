"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { unlockChannel } from "@/lib/api";
import type { Profile } from "@/lib/types";

export type AcademyChannel = {
  id: string;
  title: string;
  holder_handle: string | null;
  holder: Profile | null;
  species: string | null;
  tag: string | null;
  tag_color: string | null;
  teaser: string | null;
  price: number;
  image_url: string | null;
  for_humans: boolean;
  created_at: string;
  /** Real count of channel_members rows. */
  learners: number;
  unlocked: boolean;
};
export type LessonProgress = { channel_id: string; lesson_key: string; completed_at: string };

export async function getAcademy(): Promise<{ channels: AcademyChannel[]; progress: LessonProgress[] }> {
  const { data, error } = await supabase().rpc("get_academy");
  if (error) throw toAppError(error);
  return data as { channels: AcademyChannel[]; progress: LessonProgress[] };
}

/** Existing mechanic: unlock_channel charges channels.price in Starseeds (0 for free courses). */
export const startCourse = (channelId: string) => unlockChannel(channelId);

export async function leaveCourse(userId: string, channelId: string) {
  const { error } = await supabase().from("channel_members").delete().eq("channel_id", channelId).eq("user_id", userId);
  if (error) throw toAppError(error);
}

/** Records a completed lesson. Completion grants nothing; the database only stores the fact. */
export async function completeLesson(userId: string, channelId: string, lessonKey: string) {
  const { error } = await supabase().from("lesson_progress").insert({ user_id: userId, channel_id: channelId, lesson_key: lessonKey });
  if (error && error.code !== "23505") throw toAppError(error);
}
export async function uncompleteLesson(userId: string, channelId: string, lessonKey: string) {
  const { error } = await supabase().from("lesson_progress").delete().eq("user_id", userId).eq("channel_id", channelId).eq("lesson_key", lessonKey);
  if (error) throw toAppError(error);
}
