import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { fetchApplications, fetchNotifications } from "../../lib/api";
import type { Application, InPortalNotification } from "../../types/database.types";

export function useApplications() {
  const { currentUser } = useAuth();
  const [applications, setApplications] = useState<Application[]>([]);
  const [notifications, setNotifications] = useState<InPortalNotification[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadDashboardData() {
      if (!currentUser) return;
      setIsLoading(true);
      try {
        const [apps, notifs] = await Promise.all([
          fetchApplications(currentUser),
          fetchNotifications(currentUser.id),
        ]);
        if (!isMounted) return;
        setApplications(apps);
        setNotifications(notifs);
      } catch (err: unknown) {
        if (!isMounted) return;
        setErrorMessage(err instanceof Error ? err.message : "Failed to load applications");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadDashboardData();

    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const totalCount = applications.length;
  const draftCount = applications.filter((a) => a.status === "draft").length;
  const inReviewCount = applications.filter((a) =>
    ["submitted", "under_review", "resubmitted"].includes(a.status)
  ).length;
  const actionRequiredApps = applications.filter((a) => a.status === "corrections_required");
  const approvedCount = applications.filter((a) => a.status === "approved_next_stage").length;

  return {
    applications,
    notifications,
    isLoading,
    errorMessage,
    totalCount,
    draftCount,
    inReviewCount,
    actionRequiredApps,
    approvedCount,
  };
}
