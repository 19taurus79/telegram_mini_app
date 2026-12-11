"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import Portal from "@/components/Portal";
import InputAddress from "../inputAddress/InputAddress";
import { DeliveryRequest, ClientAddress } from "@/types/types";
import { useApplicationsStore } from "../../store/applicationsStore";
import { useUser } from "@/store/User";
import {
  requestDeliveryDetailsFromManager,
  updateDeliveryData,
  updateClientAddress,
  getDeliveryById,
} from "@/lib/api";
import { getInitData } from "@/lib/getInitData";
import {
  buildCleanDeliveryUpdateItems,
  resolveRestoredDeliveryStatus,
  stripPickupCommentPrefix,
} from "@/lib/utils/deliveryUtils";
import { formatUkrainianPhoneNumber, isUkrainianPhoneValid } from "@/lib/phoneUtils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Truck,
  X,
  Send,
  Loader2,
  MapPin,
  User,
  Phone,
  Database,
  CheckCircle2,
  MessageSquare,
} from "lucide-react";
import css from "./ConvertToDeliveryModal.module.css";

const DeliveryMiniMap = dynamic(
  () => import("../DeliveryMiniMap/DeliveryMiniMap"),
  { ssr: false }
);

const DEFAULT_LAT = 49.97306496577671;
const DEFAULT_LNG = 35.984652686977824;

interface AddressSelectPayload {
  display_name?: string;
  lat?: string | number;
  lon?: string | number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  delivery: DeliveryRequest | null;
  onSuccess?: (updatedDelivery: DeliveryRequest) => void;
}

function composeClientAddressText(clientObj: ClientAddress | null): string {
  if (!clientObj) return "";
  if (clientObj.region) {
    const parts: string[] = [];
    if (clientObj.region && clientObj.region !== "undefined") parts.push(`${clientObj.region} обл.`);
    if (clientObj.area && clientObj.area !== "undefined") parts.push(`${clientObj.area} район`);
    if (clientObj.commune && clientObj.commune !== "undefined") parts.push(`${clientObj.commune} громада`);
    if (clientObj.city && clientObj.city !== "undefined") parts.push(clientObj.city);
    if (parts.length > 0) return parts.join(", ");
  }
  return clientObj.address || "";
}

export default function ConvertToDeliveryModal({
  isOpen,
  onClose,
  delivery,
  onSuccess,
}: Props) {
  const queryClient = useQueryClient();
  const userData = useUser((state) => state.userData);
  const clients = useApplicationsStore((state) => state.clients as ClientAddress[]);
  const setClients = useApplicationsStore((state) => state.setClients);
  const updateDeliveries = useApplicationsStore((state) => state.updateDeliveries);

  const [mode, setMode] = useState<"tg" | "manual">("tg");
  const [managerPrompt, setManagerPrompt] = useState("");
  const [isSendingTg, setIsSendingTg] = useState(false);

  // Поля для ручного заполнения
  const [addressText, setAddressText] = useState("");
  const [latitude, setLatitude] = useState<number>(0);
  const [longitude, setLongitude] = useState<number>(0);
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [commentText, setCommentText] = useState("");
  const [saveAsClientDefault, setSaveAsClientDefault] = useState(false);
  const [isSavingManual, setIsSavingManual] = useState(false);

  const storeClientObj = useMemo(() => {
    if (!delivery?.client || !Array.isArray(clients)) return null;
    const targetName = delivery.client.trim().toLowerCase();
    return (
      clients.find((c) => (c.client || "").trim().toLowerCase() === targetName) || null
    );
  }, [delivery?.client, clients]);

  const { data: fetchedDeliveryDetails, isFetching: isFetchingClientAddress } = useQuery({
    queryKey: ["deliveryDetails", delivery?.id],
    queryFn: () => getDeliveryById(String(delivery?.id), getInitData()),
    enabled: Boolean(isOpen && delivery?.id),
    staleTime: 60 * 1000,
    retry: 1,
  });

  const clientObj = useMemo(() => {
    return fetchedDeliveryDetails?.client_address || storeClientObj || null;
  }, [fetchedDeliveryDetails?.client_address, storeClientObj]);

  const dbAddressText = useMemo(() => composeClientAddressText(clientObj), [clientObj]);
  const hasDbCoords = Boolean(
    clientObj &&
      Number(clientObj.latitude) !== 0 &&
      Number(clientObj.longitude) !== 0 &&
      !Number.isNaN(Number(clientObj.latitude)) &&
      !Number.isNaN(Number(clientObj.longitude))
  );
  const hasAnyDbData = Boolean(
    dbAddressText || clientObj?.representative || clientObj?.phone1 || delivery?.contact || delivery?.phone
  );

  useEffect(() => {
    if (!isOpen || !delivery) return;
    setMode("tg");
    setManagerPrompt("");
    setAddressText("");
    setLatitude(0);
    setLongitude(0);
    setContact(delivery.contact || "");
    setPhone(delivery.phone ? formatUkrainianPhoneNumber(delivery.phone) : "");
    setCommentText(stripPickupCommentPrefix(delivery.comment));
    setSaveAsClientDefault(false);
  }, [isOpen, delivery?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen || !clientObj) return;
    setLatitude((prev) => (prev === 0 && hasDbCoords ? Number(clientObj.latitude) : prev));
    setLongitude((prev) => (prev === 0 && hasDbCoords ? Number(clientObj.longitude) : prev));
    setContact((prev) => prev || clientObj.representative || "");
    setPhone((prev) =>
      prev || (clientObj.phone1 ? formatUkrainianPhoneNumber(clientObj.phone1) : "")
    );
  }, [isOpen, clientObj, hasDbCoords]);

  const handleAddressSelect = useCallback((data: AddressSelectPayload | null) => {
    if (!data) return;
    const lat = Number(data.lat) || 0;
    const lng = Number(data.lon) || 0;
    setAddressText(data.display_name || "");
    setLatitude(lat);
    setLongitude(lng);
  }, []);

  const handleMapPositionChange = useCallback((lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
  }, []);

  const handlePrefillFromDb = useCallback(() => {
    if (dbAddressText) setAddressText(dbAddressText);
    if (hasDbCoords && clientObj) {
      setLatitude(Number(clientObj.latitude));
      setLongitude(Number(clientObj.longitude));
    }
    if (clientObj?.representative || delivery?.contact) {
      setContact(delivery?.contact || clientObj?.representative || "");
    }
    const rawPhone = delivery?.phone || clientObj?.phone1 || "";
    if (rawPhone) {
      setPhone(formatUkrainianPhoneNumber(rawPhone));
    }
    toast.success("Дані з бази підставлено у форму");
  }, [clientObj, dbAddressText, delivery?.contact, delivery?.phone, hasDbCoords]);

  if (!isOpen || !delivery) return null;

  const handleRequestViaTelegram = async () => {
    setIsSendingTg(true);
    const toastId = toast.loading("Надсилання запиту менеджеру в Telegram...");
    try {
      const initData = getInitData();
      const previousStatus =
        delivery.status && delivery.status !== "Потрібні дані доставки"
          ? delivery.status
          : delivery.previous_status || "Самовивіз";

      const res = await requestDeliveryDetailsFromManager(
        delivery.id,
        managerPrompt.trim() || undefined,
        previousStatus,
        initData
      );

      const updatedDelivery: DeliveryRequest = {
        ...delivery,
        status: "Потрібні дані доставки",
        previous_status: previousStatus,
      };

      updateDeliveries([updatedDelivery]);
      queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["deliveryChat", delivery.id] });
      queryClient.invalidateQueries({ queryKey: ["deliveryChatSummaries"] });

      if (res?.telegram_sent === false) {
        const reason = res.telegram_error || "бот не прив'язаний";
        toast(`Статус оновлено, але Telegram менеджеру не надіслано (${reason})`, {
          id: toastId,
          icon: "⚠️",
          duration: 6000,
        });
      } else {
        toast.success("Запит на уточнення адреси та контакту надіслано менеджеру в Telegram!", {
          id: toastId,
        });
      }

      onSuccess?.(updatedDelivery);
      onClose();
    } catch (err) {
      console.error("Failed to request delivery details from manager:", err);
      toast.error("Помилка при надсиланні запиту менеджеру", { id: toastId });
    } finally {
      setIsSendingTg(false);
    }
  };

  const handleManualSave = async () => {
    const trimmedAddress = addressText.trim();
    const trimmedContact = contact.trim();

    if (!trimmedAddress || trimmedAddress.toLowerCase().includes("самовив")) {
      toast.error("Вкажіть коректну адресу доставки");
      return;
    }
    if (!latitude || !longitude) {
      toast.error("Оберіть адресу зі списку або вкажіть точку на карті");
      return;
    }
    if (!trimmedContact) {
      toast.error("Вкажіть контактну особу отримувача");
      return;
    }
    if (!isUkrainianPhoneValid(phone)) {
      toast.error("Введіть коректний український номер телефону (+380...)");
      return;
    }

    setIsSavingManual(true);
    const toastId = toast.loading("Переведення на звичайну доставку...");

    try {
      const initData = getInitData();
      const actorName = userData?.full_name_for_orders || "";
      const targetStatus = resolveRestoredDeliveryStatus(
        delivery.previous_status || delivery.status
      );

      const cleanItems = buildCleanDeliveryUpdateItems(
        delivery.items as ReadonlyArray<Record<string, unknown>>,
        delivery.manager || "",
        delivery.client || ""
      );
      const totalWeight =
        delivery.total_weight ||
        cleanItems.reduce((sum, item) => sum + (item.weight || 0), 0);

      const cleanComment = commentText.trim();

      const res = await updateDeliveryData(
        String(delivery.id),
        targetStatus,
        cleanItems,
        totalWeight,
        initData,
        actorName,
        undefined,
        {
          address: trimmedAddress,
          contact: trimmedContact,
          phone,
          comment: cleanComment,
          latitude,
          longitude,
        }
      );

      if (res && res.warnings && res.warnings.length > 0) {
        res.warnings.forEach((warn) => toast(warn, { icon: "⚠️", duration: 6000 }));
      }

      if (saveAsClientDefault && clientObj && clientObj.id) {
        try {
          const clientPayload = {
            ...clientObj,
            address: trimmedAddress,
            latitude,
            longitude,
            representative: trimmedContact,
            phone1: phone,
          };
          await updateClientAddress({
            id: clientObj.id,
            clientData: clientPayload as unknown as Parameters<typeof updateClientAddress>[0]["clientData"],
            initData,
          });
          setClients((prev: ClientAddress[]) =>
            prev.map((c) => (c.id === clientObj.id ? { ...c, ...clientPayload } : c))
          );
          queryClient.invalidateQueries({ queryKey: ["clients"] });
        } catch (clientErr) {
          console.warn("Could not update client default address:", clientErr);
        }
      }

      const updatedDelivery: DeliveryRequest = {
        ...delivery,
        status: targetStatus,
        address: trimmedAddress,
        contact: trimmedContact,
        phone,
        comment: cleanComment,
        latitude,
        longitude,
      };

      updateDeliveries([updatedDelivery]);
      queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["deliveryChat", delivery.id] });

      toast.success(`Заявку переведено на доставку (${targetStatus})!`, { id: toastId });
      onSuccess?.(updatedDelivery);
      onClose();
    } catch (err) {
      console.error("Failed to convert pickup to delivery:", err);
      toast.error("Помилка при переведенні на доставку", { id: toastId });
    } finally {
      setIsSavingManual(false);
    }
  };

  const mapLat = latitude || (hasDbCoords && clientObj ? Number(clientObj.latitude) : DEFAULT_LAT);
  const mapLng = longitude || (hasDbCoords && clientObj ? Number(clientObj.longitude) : DEFAULT_LNG);

  return (
    <Portal>
      <div className={css.overlay} onClick={onClose}>
        <div className={css.modal} onClick={(e) => e.stopPropagation()}>
          {/* Header */}
          <div className={css.header}>
            <div className={css.titleArea}>
              <div className={css.titleRow}>
                <h3 className={css.title}>
                  <Truck size={20} color="#38bdf8" />
                  Переведення на звичайну доставку
                </h3>
                <span className={css.idBadge}>№{delivery.id}</span>
              </div>
              <p className={css.subtitle}>
                Уточнення адреси та контакту отримувача перед зміною з самовивозу
              </p>
            </div>
            <button className={css.closeBtn} onClick={onClose} aria-label="Закрити">
              <X size={20} />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className={css.modeTabs}>
            <button
              type="button"
              className={`${css.modeTab} ${mode === "tg" ? css.modeTabActive : ""}`}
              onClick={() => setMode("tg")}
            >
              <Send size={15} />
              Запитати у менеджера (TG)
            </button>
            <button
              type="button"
              className={`${css.modeTab} ${mode === "manual" ? css.modeTabActive : ""}`}
              onClick={() => setMode("manual")}
            >
              <CheckCircle2 size={15} />
              Заповнити вручну
            </button>
          </div>

          {/* Body */}
          <div className={css.body}>
            <div className={css.infoBanner}>
              <div className={css.infoRow}>
                <span className={css.infoLabel}>Клієнт:</span>
                <span className={css.infoValue}>{delivery.client}</span>
              </div>
              <div className={css.infoRow}>
                <span className={css.infoLabel}>Менеджер:</span>
                <span className={css.infoValue}>{delivery.manager || "—"}</span>
              </div>
              <div className={css.infoRow}>
                <span className={css.infoLabel}>Поточний статус / дата:</span>
                <span className={css.infoValue}>
                  {delivery.status} • {delivery.delivery_date || "Без дати"}
                </span>
              </div>
            </div>

            {hasAnyDbData && (
              <div className={css.dbPreviewCard}>
                <div className={css.dbPreviewTitle}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Database size={14} />
                    Дані у базі (потребують підтвердження менеджером)
                  </span>
                  {mode === "manual" && (
                    <button
                      type="button"
                      className={css.prefillBtn}
                      onClick={handlePrefillFromDb}
                    >
                      Підставити з БД
                    </button>
                  )}
                </div>
                <div className={css.dbPreviewText}>
                  <div>
                    <strong>Адреса (довідник):</strong>{" "}
                    {isFetchingClientAddress && !clientObj ? (
                      <span>Завантаження з бази...</span>
                    ) : (
                      <>
                        {dbAddressText || "Відсутня"}
                        {hasDbCoords ? " ✓ (координати є)" : " ⚠️ (немає координат)"}
                      </>
                    )}
                  </div>
                  <div>
                    <strong>Контакт:</strong>{" "}
                    {delivery.contact || clientObj?.representative || "Не вказано"}{" "}
                    {delivery.phone || clientObj?.phone1
                      ? `(${delivery.phone || clientObj?.phone1})`
                      : ""}
                  </div>
                </div>
              </div>
            )}

            {mode === "tg" ? (
              <>
                <div className={css.tgNoticeBox}>
                  <div>
                    <strong>Як це спрацює у Telegram:</strong>
                  </div>
                  <div>
                    • Статус заявки зміниться на <b>«Потрібні дані доставки»</b> (після відповіді
                    відновиться на <b>«{resolveRestoredDeliveryStatus(delivery.previous_status || delivery.status)}»</b>).
                  </div>
                  <div>
                    • Менеджер отримає повідомлення з кнопкою <b>Mini App</b> для введення/редагування
                    адреси, точки на карті та контакту.
                  </div>
                  {hasDbCoords && dbAddressText && (clientObj?.representative || delivery.contact) && (
                    <div>
                      • Оскільки у базі вже є адреса й контакт, у боті також з&apos;явиться{" "}
                      <b>швидка кнопка підтвердження в 1 клік</b>.
                    </div>
                  )}
                </div>

                <div className={css.fieldGroup}>
                  <label className={css.fieldLabel}>
                    <MessageSquare size={14} /> Коментар / питання для менеджера (необов&apos;язково)
                  </label>
                  <textarea
                    className={css.textarea}
                    placeholder="Наприклад: Підтвердіть, будь ласка, актуальну адресу вивантаження та контакт отримувача..."
                    value={managerPrompt}
                    onChange={(e) => setManagerPrompt(e.target.value)}
                    rows={3}
                  />
                </div>
              </>
            ) : (
              <>
                <div className={css.fieldGroup}>
                  <label className={css.fieldLabel}>
                    <MapPin size={14} /> Пошук населеного пункту
                  </label>
                  <InputAddress onAddressSelect={handleAddressSelect} />
                </div>

                <div className={css.fieldGroup}>
                  <label className={css.fieldLabel}>
                    <MapPin size={14} /> Адреса доставки (текст)
                  </label>
                  <input
                    className={css.input}
                    value={addressText}
                    onChange={(e) => setAddressText(e.target.value)}
                    placeholder="Оберіть вище або уточніть адресу вивантаження"
                  />
                </div>

                <div className={css.fieldGroup}>
                  <DeliveryMiniMap
                    latitude={mapLat}
                    longitude={mapLng}
                    onPositionChange={handleMapPositionChange}
                    height={190}
                    interactive={true}
                  />
                  <span className={css.mapHint}>
                    Клікніть по карті або перетягніть маркер для точної точки ({mapLat.toFixed(5)},{" "}
                    {mapLng.toFixed(5)})
                  </span>
                </div>

                <div className={css.twoCols}>
                  <div className={css.fieldGroup}>
                    <label className={css.fieldLabel}>
                      <User size={14} /> Контактна особа
                    </label>
                    <input
                      className={css.input}
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="ПІБ або ім'я отримувача"
                    />
                  </div>
                  <div className={css.fieldGroup}>
                    <label className={css.fieldLabel}>
                      <Phone size={14} /> Телефон
                    </label>
                    <input
                      type="tel"
                      className={css.input}
                      value={phone}
                      onChange={(e) => setPhone(formatUkrainianPhoneNumber(e.target.value))}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData.getData("text");
                        setPhone(formatUkrainianPhoneNumber(pasted));
                      }}
                      onFocus={(e) => {
                        if (!e.target.value) setPhone("+380");
                      }}
                      placeholder="+380 (XX) XXX-XX-XX"
                    />
                  </div>
                </div>

                <div className={css.fieldGroup}>
                  <label className={css.fieldLabel}>
                    <MessageSquare size={14} /> Коментар до доставки (технічний префікс САМОВИВІЗ видалено)
                  </label>
                  <textarea
                    className={css.textarea}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Коментар менеджера до замовлення..."
                    rows={2}
                  />
                </div>

                {clientObj?.id && (
                  <label className={css.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={saveAsClientDefault}
                      onChange={(e) => setSaveAsClientDefault(e.target.checked)}
                    />
                    <span>Оновити цю адресу та контакт у довіднику клієнта «{delivery.client}»</span>
                  </label>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className={css.footer}>
            <button
              type="button"
              className={css.cancelBtn}
              onClick={onClose}
              disabled={isSendingTg || isSavingManual}
            >
              Скасувати
            </button>
            {mode === "tg" ? (
              <button
                type="button"
                className={css.tgSubmitBtn}
                onClick={handleRequestViaTelegram}
                disabled={isSendingTg}
              >
                {isSendingTg ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Надсилання...
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    Надіслати запит менеджеру в TG
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                className={css.manualSubmitBtn}
                onClick={handleManualSave}
                disabled={isSavingManual}
              >
                {isSavingManual ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Збереження...
                  </>
                ) : (
                  <>
                    <Truck size={15} />
                    Перевести на доставку
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
