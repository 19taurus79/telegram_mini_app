"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BellOff, Bell } from "lucide-react";
import toast from "react-hot-toast";
import { useInitData } from "@/store/InitData";
import {
  getNotificationPreferences,
  updateNotificationPreference,
  NotificationPreferencesResponse,
} from "@/lib/api";
import css from "./DisabledNotificationsWidget.module.css";

function formatMutedUntil(isoDate: string | null): string {
  if (!isoDate) return "вимкнено назавжди";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "тимчасово вимкнено";
  return `на паузі до ${parsed.toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export default function DisabledNotificationsWidget() {
  const [isMounted, setIsMounted] = useState(false);
  const initData = useInitData((state) => state.initData);
  const queryClient = useQueryClient();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { data } = useQuery<NotificationPreferencesResponse>({
    queryKey: ["notification-preferences", initData],
    queryFn: () => getNotificationPreferences(initData ?? ""),
    enabled: isMounted && Boolean(initData),
    staleTime: 60 * 1000,
    retry: 1,
  });

  const enableMutation = useMutation({
    mutationFn: (notificationType: string) =>
      updateNotificationPreference(initData ?? "", notificationType, true),
    onSuccess: (updated) => {
      queryClient.setQueryData(["notification-preferences", initData], updated);
      toast.success("Сповіщення знову увімкнено");
    },
    onError: () => {
      toast.error("Не вдалося оновити налаштування сповіщень");
    },
  });

  const handleEnable = useCallback(
    (notificationType: string) => {
      enableMutation.mutate(notificationType);
    },
    [enableMutation]
  );

  if (!isMounted || !data || data.disabled_count === 0) {
    return null;
  }

  return (
    <div className={css.card}>
      <div className={css.headerRow}>
        <div className={css.iconWrapper}>
          <BellOff size={20} color="var(--alert-color)" />
        </div>
        <div className={css.titleGroup}>
          <h3 className={css.title}>Вимкнено сповіщення</h3>
          <span className={css.badge}>{data.disabled_count}</span>
        </div>
      </div>

      <p className={css.description}>
        Ви відключили частину автоматичних сповіщень у Telegram. Можете увімкнути їх назад у будь-який момент:
      </p>

      <ul className={css.list}>
        {data.disabled.map((item) => (
          <li key={item.notification_type} className={css.listItem}>
            <div className={css.itemText}>
              <span className={css.itemLabel}>{item.label}</span>
              <span className={css.itemDesc}>
                {formatMutedUntil(item.muted_until)} · {item.description}
              </span>
            </div>
            <button
              type="button"
              className={css.enableBtn}
              disabled={enableMutation.isPending}
              onClick={() => handleEnable(item.notification_type)}
            >
              <Bell size={14} />
              <span>Увімкнути</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
