import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { fetchAnnouncements, fetchDeadlines } from "../../lib/api";
import type { Announcement, StudentDeadline } from "../../types/database.types";

export function useDashboardExtras() {
  const { currentUser } = useAuth();
  const [deadlines, setDeadlines] = useState<StudentDeadline[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [deadlinesLoading, setDeadlinesLoading] = useState<boolean>(true);
  const [announcementsLoading, setAnnouncementsLoading] = useState<boolean>(true);
  const [deadlinesError, setDeadlinesError] = useState<string | null>(null);
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null);

  // Deadlines load on their own; an error here never affects announcements.
  useEffect(() => {
    let cancelled = false;

    async function loadDeadlines() {
      if (!currentUser) {
        if (!cancelled) setDeadlinesLoading(false);
        return;
      }
      setDeadlinesLoading(true);
      setDeadlinesError(null);
      try {
        const data = await fetchDeadlines(currentUser.id);
        if (cancelled) return;
        setDeadlines(data);
      } catch (err: unknown) {
        if (cancelled) return;
        setDeadlines([]);
        setDeadlinesError(err instanceof Error ? err.message : "Failed to load deadlines");
      } finally {
        if (!cancelled) setDeadlinesLoading(false);
      }
    }

    loadDeadlines();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // Announcements load on their own; an error here never affects deadlines.
  useEffect(() => {
    let cancelled = false;

    async function loadAnnouncements() {
      setAnnouncementsLoading(true);
      setAnnouncementsError(null);
      try {
        const data = await fetchAnnouncements();
        if (cancelled) return;
        setAnnouncements(data);
      } catch (err: unknown) {
        if (cancelled) return;
        setAnnouncements([]);
        setAnnouncementsError(err instanceof Error ? err.message : "Failed to load announcements");
      } finally {
        if (!cancelled) setAnnouncementsLoading(false);
      }
    }

    loadAnnouncements();
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    deadlines,
    announcements,
    deadlinesLoading,
    announcementsLoading,
    deadlinesError,
    announcementsError,
  };
}
