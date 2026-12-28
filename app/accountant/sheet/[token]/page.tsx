"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  Filter,
  HelpCircle,
  Loader2,
  Printer,
  Send,
} from "lucide-react";
import {
  type AccountantSheetData,
  type AccountantSheetItem,
  completeAccountantSheet,
  getAccountantSheet,
  reportAccountantSheetQuestion,
  saveAccountantSheetProgress,
} from "@/lib/api";
import css from "./AccountantSheet.module.css";

interface ResolvedItem {
  key: string;
  partyKeys: string[];
  orderRef: string;
  item: AccountantSheetItem;
}

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded).replace(/\.0+$/, "");
}

function formatDateTime(iso?: string): string {
  if (!iso) return "";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return `${dt.toLocaleDateString("uk-UA")} о ${dt.toLocaleTimeString("uk-UA", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch {
    return iso;
  }
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted browsers / non-HTTPS contexts
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function parseArrayField<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function buildItemKey(orderIdx: number, orderRef: string, itemIdx: number, item: AccountantSheetItem): string {
  if (item.key) return item.key;
  return `o${orderIdx}_${orderRef}_i${itemIdx}_${item.product}`;
}

function buildPartyKey(itemKey: string, partyIdx: number, party: string): string {
  return `${itemKey}__p${partyIdx}_${party}`;
}

export default function AccountantSheetPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";

  const [sheet, setSheet] = useState<AccountantSheetData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkedSet, setCheckedSet] = useState<Set<string>>(new Set());
  const [showOnlyUnchecked, setShowOnlyUnchecked] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "local">("idle");

  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completeNote, setCompleteNote] = useState("");
  const [isSubmittingComplete, setIsSubmittingComplete] = useState(false);

  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState(false);

  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLoadedRef = useRef(false);

  const storageKey = useMemo(() => (token ? `accountant_sheet_${token}` : ""), [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const data = await getAccountantSheet(token);
        if (!active) return;
        if (!data || typeof data !== "object") {
          setErrorMessage("Некоректна відповідь сервера при завантаженні відомості.");
          return;
        }
        const parsedOrders = parseArrayField<AccountantSheetData["orders"][number]>(data.orders);
        if (!Array.isArray(data.orders) && typeof data.orders !== "string") {
          setErrorMessage("Некоректна відповідь сервера при завантаженні відомості.");
          return;
        }
        const normalized: AccountantSheetData = {
          ...data,
          delivery_ids: parseArrayField<number>(data.delivery_ids),
          checked_keys: parseArrayField<string>(data.checked_keys),
          orders: parsedOrders,
        };
        setSheet(normalized);

        const initial = new Set<string>(normalized.checked_keys || []);
        if (initial.size === 0 && storageKey) {
          try {
            const raw = localStorage.getItem(storageKey);
            if (raw) {
              const parsed = JSON.parse(raw) as unknown;
              if (Array.isArray(parsed)) {
                parsed.forEach((k) => {
                  if (typeof k === "string") initial.add(k);
                });
              }
            }
          } catch {
            // Ignore localStorage parse errors
          }
        }
        setCheckedSet(initial);
        hasLoadedRef.current = true;
      } catch (err: unknown) {
        if (!active) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          setErrorMessage("Відомість не знайдена або посилання застаріло.");
        } else {
          setErrorMessage("Не вдалося завантажити відомість. Перевірте підключення або зверніться до логіста.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [token, storageKey]);

  // Persist locally & debounced sync with backend
  const persistProgress = useCallback(
    (nextSet: Set<string>) => {
      const list = Array.from(nextSet);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(list));
        } catch {
          // Ignore storage quota errors
        }
      }
      if (!token || !hasLoadedRef.current) return;

      setSyncState("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          await saveAccountantSheetProgress(token, list);
          setSyncState("saved");
        } catch {
          setSyncState("local");
        }
      }, 450);
    },
    [storageKey, token]
  );

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleCopy = useCallback(async (id: string, value: string, label?: string) => {
    const ok = await copyTextWithFallback(value);
    if (!ok) {
      toast.error("Не вдалося скопіювати. Спробуйте виділити текст вручну.");
      return;
    }
    setCopiedId(id);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    toast.success(label ? `Скопійовано ${label}: ${value}` : `Скопійовано: ${value}`, {
      duration: 1800,
    });
  }, []);

  const resolvedOrders = useMemo(() => {
    if (!sheet || !Array.isArray(sheet.orders)) return [];
    return sheet.orders.map((order, orderIdx) => {
      const items: ResolvedItem[] = (order.items || []).map((item, itemIdx) => {
        const key = buildItemKey(orderIdx, order.order_ref, itemIdx, item);
        const partyKeys = (item.parties || []).map((p, pIdx) =>
          buildPartyKey(key, pIdx, p.party)
        );
        return { key, partyKeys, orderRef: order.order_ref, item };
      });
      return { order, orderIdx, items };
    });
  }, [sheet]);

  const allItems = useMemo(() => resolvedOrders.flatMap((o) => o.items), [resolvedOrders]);

  const totalItems = allItems.length;
  const checkedItemsCount = useMemo(
    () => allItems.filter((i) => checkedSet.has(i.key)).length,
    [allItems, checkedSet]
  );
  const progressPercent = totalItems > 0 ? Math.round((checkedItemsCount / totalItems) * 100) : 0;

  const totalQty = useMemo(
    () => allItems.reduce((sum, i) => sum + (Number(i.item.quantity) || 0), 0),
    [allItems]
  );
  const totalWeight = useMemo(
    () => allItems.reduce((sum, i) => sum + (Number(i.item.weight) || 0), 0),
    [allItems]
  );
  const missingPartyCount = useMemo(
    () => allItems.filter((i) => !i.item.parties || i.item.parties.length === 0).length,
    [allItems]
  );

  const toggleItem = useCallback(
    (entry: ResolvedItem) => {
      setCheckedSet((prev) => {
        const next = new Set(prev);
        const willCheck = !next.has(entry.key);
        if (willCheck) {
          next.add(entry.key);
          entry.partyKeys.forEach((pk) => next.add(pk));
        } else {
          next.delete(entry.key);
          entry.partyKeys.forEach((pk) => next.delete(pk));
        }
        persistProgress(next);
        return next;
      });
    },
    [persistProgress]
  );

  const toggleParty = useCallback(
    (entry: ResolvedItem, partyKey: string) => {
      setCheckedSet((prev) => {
        const next = new Set(prev);
        if (next.has(partyKey)) {
          next.delete(partyKey);
        } else {
          next.add(partyKey);
        }
        const allPartiesChecked =
          entry.partyKeys.length > 0 && entry.partyKeys.every((pk) => next.has(pk));
        if (allPartiesChecked) {
          next.add(entry.key);
        } else {
          next.delete(entry.key);
        }
        persistProgress(next);
        return next;
      });
    },
    [persistProgress]
  );

  const handleMarkAll = useCallback(() => {
    setCheckedSet((prev) => {
      const next = new Set(prev);
      allItems.forEach((entry) => {
        next.add(entry.key);
        entry.partyKeys.forEach((pk) => next.add(pk));
      });
      persistProgress(next);
      return next;
    });
    toast.success("Усі позиції відмічено");
  }, [allItems, persistProgress]);

  const handleSubmitComplete = async () => {
    if (!token) return;
    setIsSubmittingComplete(true);
    try {
      const res = await completeAccountantSheet(token, {
        note: completeNote.trim() || undefined,
        checked_keys: Array.from(checkedSet),
      });
      setSheet((prev) =>
        prev
          ? {
              ...prev,
              status: "completed",
              completed_at: res.completed_at || new Date().toISOString(),
            }
          : prev
      );
      setIsCompleteModalOpen(false);
      setCompleteNote("");
      toast.success("Позначено як готово! Логістам надіслано сповіщення в Telegram.");
    } catch {
      toast.error("Не вдалося відправити статус. Спробуйте ще раз.");
    } finally {
      setIsSubmittingComplete(false);
    }
  };

  const handleSubmitQuestion = async () => {
    if (!token) return;
    const trimmed = questionText.trim();
    if (!trimmed) {
      toast.error("Вкажіть коротке питання або коментар");
      return;
    }
    setIsSubmittingQuestion(true);
    try {
      await reportAccountantSheetQuestion(token, trimmed);
      setSheet((prev) =>
        prev ? { ...prev, status: "question", question_text: trimmed } : prev
      );
      setIsQuestionModalOpen(false);
      setQuestionText("");
      toast.success("Питання надіслано логістам у Telegram.");
    } catch {
      toast.error("Не вдалося надіслати питання. Спробуйте ще раз.");
    } finally {
      setIsSubmittingQuestion(false);
    }
  };

  if (isLoading) {
    return (
      <div className={css.page}>
        <div className={css.centerState}>
          <Loader2 size={32} className={css.spinner} color="#0284c7" />
          <div>Завантаження відомості...</div>
        </div>
      </div>
    );
  }

  if (errorMessage || !sheet) {
    return (
      <div className={css.page}>
        <div className={css.centerState}>
          <AlertTriangle size={36} color="#d97706" />
          <h2 style={{ margin: 0 }}>Не вдалося відкрити відомість</h2>
          <p style={{ margin: 0, maxWidth: 420 }}>{errorMessage || "Посилання недійсне."}</p>
        </div>
      </div>
    );
  }

  const visibleOrders = showOnlyUnchecked
    ? resolvedOrders
        .map((group) => ({
          ...group,
          items: group.items.filter((entry) => !checkedSet.has(entry.key)),
        }))
        .filter((group) => group.items.length > 0)
    : resolvedOrders;

  const isCompleted = sheet.status === "completed";

  const deliveryIds = Array.isArray(sheet.delivery_ids) ? sheet.delivery_ids : [];
  const ordersList = Array.isArray(sheet.orders) ? sheet.orders : [];

  return (
    <div className={css.page}>
      <div className={css.container}>
        {/* ─── STICKY HEADER ─── */}
        <header className={css.topBar}>
          <div className={css.topRow}>
            <div className={css.titleGroup}>
              <h1 className={css.title}>
                <span>Відомість для бухгалтера</span>
                {deliveryIds.length > 0 && (
                  <span style={{ color: "#64748b", fontWeight: 500, fontSize: 16 }}>
                    ({deliveryIds.map((id) => `#${id}`).join(", ")})
                  </span>
                )}
              </h1>
              <div className={css.metaRow}>
                {sheet.delivery_type && <span className={css.metaChip}>{sheet.delivery_type}</span>}
                {sheet.delivery_date && (
                  <span className={css.metaChip}>Дата: {sheet.delivery_date}</span>
                )}
                {sheet.accountant_name && (
                  <span className={css.metaChip}>Бухгалтер: {sheet.accountant_name}</span>
                )}
                {sheet.ttn && (
                  <button
                    type="button"
                    className={`${css.metaChip} ${css.copyBtn} ${
                      copiedId === "ttn" ? css.copyBtnCopied : ""
                    }`}
                    onClick={() => handleCopy("ttn", sheet.ttn || "", "ТТН")}
                    title="Натисніть, щоб скопіювати ТТН"
                  >
                    {copiedId === "ttn" ? <Check size={13} /> : <Copy size={13} />}
                    <span>ТТН: {sheet.ttn}</span>
                  </button>
                )}
              </div>
            </div>

            <div className={css.actionsRow}>
              <button
                type="button"
                className={`${css.btn} ${showOnlyUnchecked ? css.btnActive : ""}`}
                onClick={() => setShowOnlyUnchecked((prev) => !prev)}
                title="Приховати вже відмічені позиції"
              >
                <Filter size={15} />
                <span>{showOnlyUnchecked ? "Показати всі" : "Тільки неопрацьовані"}</span>
              </button>

              <button
                type="button"
                className={css.btn}
                onClick={handleMarkAll}
                disabled={totalItems === 0 || checkedItemsCount === totalItems}
                title="Відмітити всі позиції як опрацьовані"
              >
                <CheckCheck size={15} />
                <span>Відмітити всі</span>
              </button>

              <button
                type="button"
                className={css.btn}
                onClick={() => window.print()}
                title="Друкувати відомість"
              >
                <Printer size={15} />
                <span>Друк</span>
              </button>

              <button
                type="button"
                className={`${css.btn} ${css.btnQuestion}`}
                onClick={() => setIsQuestionModalOpen(true)}
                title="Повідомити логістів про питання щодо позицій"
              >
                <HelpCircle size={15} />
                <span>Є питання</span>
              </button>

              <button
                type="button"
                className={`${css.btn} ${css.btnPrimary}`}
                onClick={() => setIsCompleteModalOpen(true)}
                disabled={isCompleted}
                title={
                  isCompleted
                    ? "Відомість вже позначено як виписану"
                    : "Позначити як готово та сповістити логістів у Telegram"
                }
              >
                <CheckCircle2 size={15} />
                <span>{isCompleted ? "Готово ✓" : "Готово / Виписано"}</span>
              </button>
            </div>
          </div>

          <div className={css.progressWrap}>
            <div className={css.progressTrack}>
              <div className={css.progressFill} style={{ width: `${progressPercent}%` }} />
            </div>
            <div className={css.progressLabel}>
              Опрацьовано: {checkedItemsCount} з {totalItems} ({progressPercent}%)
            </div>
            {syncState === "saving" && <div className={css.syncBadge}>Збереження...</div>}
            {syncState === "saved" && <div className={css.syncBadge}>Збережено ✓</div>}
            {syncState === "local" && (
              <div className={css.syncBadge} title="Збережено у цьому браузері">
                Локально
              </div>
            )}
          </div>
        </header>

        {/* ─── STATUS BANNERS ─── */}
        {isCompleted && (
          <div className={`${css.banner} ${css.bannerSuccess}`}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Відомість позначено як виписану.</strong>{" "}
              {sheet.completed_at ? `(${formatDateTime(sheet.completed_at)})` : ""} Логісти
              отримали сповіщення в Telegram.
            </div>
          </div>
        )}

        {sheet.status === "question" && sheet.question_text && (
          <div className={`${css.banner} ${css.bannerWarning}`}>
            <HelpCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Надіслано питання логістам:</strong> {sheet.question_text}
            </div>
          </div>
        )}

        {sheet.updated_after_sent && (
          <div className={`${css.banner} ${css.bannerWarning}`}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Увага: доставка оновлювалась після відправки.</strong> Перевірте актуальні
              кількості та партії перед випискою.
            </div>
          </div>
        )}

        {sheet.comment && (
          <div className={`${css.banner} ${css.bannerInfo}`}>
            <div>
              <strong>Коментар від логіста:</strong> {sheet.comment}
            </div>
          </div>
        )}

        {/* ─── SUMMARY CARDS ─── */}
        <section className={css.summaryStrip}>
          <div className={css.summaryCard}>
            <span className={css.summaryLabel}>Заявок / доповнень</span>
            <span className={css.summaryValue}>{ordersList.length}</span>
          </div>
          <div className={css.summaryCard}>
            <span className={css.summaryLabel}>Позицій</span>
            <span className={css.summaryValue}>{totalItems}</span>
          </div>
          <div className={css.summaryCard}>
            <span className={css.summaryLabel}>Загальна к-сть</span>
            <span className={css.summaryValue}>{formatQty(totalQty)}</span>
          </div>
          <div className={css.summaryCard}>
            <span className={css.summaryLabel}>Загальна вага</span>
            <span className={css.summaryValue}>{formatQty(totalWeight)} кг</span>
          </div>
          {missingPartyCount > 0 && (
            <div
              className={css.summaryCard}
              style={{ background: "#fffbeb", borderColor: "#fcd34d" }}
            >
              <span className={css.summaryLabel} style={{ color: "#92400e" }}>
                Без партії
              </span>
              <span className={css.summaryValue} style={{ color: "#b45309" }}>
                {missingPartyCount} поз.
              </span>
            </div>
          )}
        </section>

        {/* ─── ORDERS & ITEMS ─── */}
        {visibleOrders.length === 0 ? (
          <div className={css.emptyFilter}>
            Усі позиції опрацьовано! Натисніть «Показати всі», щоб переглянути повний список.
          </div>
        ) : (
          visibleOrders.map(({ order, orderIdx, items }) => {
            const clientCopyId = `client_${orderIdx}`;
            const orderRefCopyId = `ref_${orderIdx}`;
            return (
              <section key={`${order.order_ref}_${orderIdx}`} className={css.orderCard}>
                <div className={css.orderHeader}>
                  <div className={css.orderHeaderLeft}>
                    <div className={css.clientTitle}>
                      <button
                        type="button"
                        className={`${css.copyBtn} ${
                          copiedId === clientCopyId ? css.copyBtnCopied : ""
                        }`}
                        onClick={() => handleCopy(clientCopyId, order.client, "клієнта")}
                        title="Натисніть, щоб скопіювати клієнта"
                      >
                        <span>{order.client}</span>
                        {copiedId === clientCopyId ? <Check size={14} /> : <Copy size={13} />}
                      </button>
                    </div>
                    <div className={css.orderMeta}>
                      {order.manager && <span>Менеджер: {order.manager}</span>}
                      {order.address && <span>Адреса: {order.address}</span>}
                    </div>
                    {order.comment && (
                      <div className={css.orderNote}>
                        <span>Примітка заявки:</span>
                        <strong>{order.comment}</strong>
                      </div>
                    )}
                  </div>

                  {order.order_ref && (
                    <button
                      type="button"
                      className={`${css.orderRefChip} ${
                        copiedId === orderRefCopyId ? css.copyBtnCopied : ""
                      }`}
                      onClick={() => handleCopy(orderRefCopyId, order.order_ref, "доповнення")}
                      title="Натисніть, щоб скопіювати номер доповнення"
                    >
                      {copiedId === orderRefCopyId ? <Check size={13} /> : <Copy size={13} />}
                      <span>#{order.order_ref}</span>
                    </button>
                  )}
                </div>

                <div className={css.tableWrap}>
                  <table className={css.table}>
                    <thead>
                      <tr>
                        <th className={css.checkboxCell}>✓</th>
                        <th>Товар</th>
                        <th style={{ width: 110 }}>К-сть</th>
                        <th>Складські партії (клік — копіювати партію)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((entry) => {
                        const isChecked = checkedSet.has(entry.key);
                        const prodName = entry.item.nomenclature || entry.item.product;
                        const prodCopyId = `prod_${entry.key}`;
                        const qtyStr = formatQty(entry.item.quantity);
                        const qtyCopyId = `qty_${entry.key}`;

                        return (
                          <tr
                            key={entry.key}
                            className={`${css.row} ${isChecked ? css.rowChecked : ""}`}
                          >
                            <td className={css.checkboxCell}>
                              <input
                                type="checkbox"
                                className={css.checkbox}
                                checked={isChecked}
                                onChange={() => toggleItem(entry)}
                                aria-label={`Відмітити ${prodName}`}
                              />
                            </td>

                            <td>
                              <button
                                type="button"
                                className={`${css.copyBtn} ${css.productText} ${
                                  copiedId === prodCopyId ? css.copyBtnCopied : ""
                                }`}
                                onClick={() => handleCopy(prodCopyId, prodName, "товар")}
                                title="Натисніть, щоб скопіювати назву товару"
                              >
                                <span>{prodName}</span>
                                {copiedId === prodCopyId && <Check size={13} />}
                              </button>
                              {entry.item.weight ? (
                                <div className={css.productSub}>
                                  Вага: {formatQty(entry.item.weight)} кг
                                </div>
                              ) : null}
                            </td>

                            <td className={css.qtyCell}>
                              <button
                                type="button"
                                className={`${css.copyBtn} ${
                                  copiedId === qtyCopyId ? css.copyBtnCopied : ""
                                }`}
                                onClick={() => handleCopy(qtyCopyId, qtyStr, "кількість")}
                                title="Натисніть, щоб скопіювати кількість"
                              >
                                <span>{qtyStr} шт</span>
                                {copiedId === qtyCopyId && <Check size={13} />}
                              </button>
                            </td>

                            <td>
                              {entry.item.parties && entry.item.parties.length > 0 ? (
                                <div className={css.partiesList}>
                                  {entry.item.parties.map((p, pIdx) => {
                                    const pKey = entry.partyKeys[pIdx];
                                    const isPartyChecked = checkedSet.has(pKey) || isChecked;
                                    const pCopyId = `party_${pKey}`;
                                    return (
                                      <div
                                        key={pKey}
                                        className={`${css.partyRow} ${
                                          isPartyChecked ? css.partyRowChecked : ""
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          className={css.partyCheckbox}
                                          checked={isPartyChecked}
                                          onChange={() => toggleParty(entry, pKey)}
                                          aria-label={`Відмітити партію ${p.party}`}
                                        />
                                        <button
                                          type="button"
                                          className={`${css.partyCode} ${
                                            copiedId === pCopyId ? css.copyBtnCopied : ""
                                          }`}
                                          onClick={() => handleCopy(pCopyId, p.party, "партію")}
                                          title="Натисніть, щоб скопіювати партію"
                                        >
                                          {copiedId === pCopyId ? (
                                            <Check size={13} />
                                          ) : (
                                            <Copy size={12} />
                                          )}
                                          <span>{p.party}</span>
                                        </button>
                                        <span className={css.partyQty}>
                                          — {formatQty(p.moved_q)} шт
                                        </span>
                                        {p.warehouse && (
                                          <span className={css.partyWarehouse}>
                                            · {p.warehouse}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className={css.noPartyBadge}>
                                  <AlertTriangle size={13} />
                                  <span>Партія не призначена</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* ─── COMPLETE MODAL ─── */}
      {isCompleteModalOpen && (
        <div
          className={css.modalOverlay}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingComplete) {
              setIsCompleteModalOpen(false);
            }
          }}
        >
          <div className={css.modal}>
            <h3 className={css.modalTitle}>Підтвердити «Готово / Виписано»</h3>
            <p className={css.modalDesc}>
              Логістам у Telegram надійде сповіщення, що цю відомість опрацьовано.
              {checkedItemsCount < totalItems && (
                <>
                  {" "}
                  <strong>
                    Зараз відмічено {checkedItemsCount} з {totalItems} позицій.
                  </strong>
                </>
              )}
            </p>
            <textarea
              className={css.textarea}
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
              placeholder="Коментар (необов'язково, наприклад номер видаткової накладної)..."
              disabled={isSubmittingComplete}
            />
            <div className={css.modalActions}>
              <button
                type="button"
                className={css.btn}
                onClick={() => setIsCompleteModalOpen(false)}
                disabled={isSubmittingComplete}
              >
                Скасувати
              </button>
              <button
                type="button"
                className={`${css.btn} ${css.btnPrimary}`}
                onClick={handleSubmitComplete}
                disabled={isSubmittingComplete}
              >
                {isSubmittingComplete ? (
                  <>
                    <Loader2 size={15} className={css.spinner} />
                    <span>Відправка...</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Підтвердити</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── QUESTION MODAL ─── */}
      {isQuestionModalOpen && (
        <div
          className={css.modalOverlay}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingQuestion) {
              setIsQuestionModalOpen(false);
            }
          }}
        >
          <div className={css.modal}>
            <h3 className={css.modalTitle}>Є питання до логіста</h3>
            <p className={css.modalDesc}>
              Опишіть питання по товару або партії — повідомлення одразу піде логістам у Telegram.
            </p>
            <textarea
              className={css.textarea}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Наприклад: не вистачає партії 045 по Тенерісу, уточніть..."
              disabled={isSubmittingQuestion}
            />
            <div className={css.modalActions}>
              <button
                type="button"
                className={css.btn}
                onClick={() => setIsQuestionModalOpen(false)}
                disabled={isSubmittingQuestion}
              >
                Скасувати
              </button>
              <button
                type="button"
                className={`${css.btn} ${css.btnQuestion}`}
                onClick={handleSubmitQuestion}
                disabled={isSubmittingQuestion}
              >
                {isSubmittingQuestion ? (
                  <>
                    <Loader2 size={15} className={css.spinner} />
                    <span>Відправка...</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Надіслати питання</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
