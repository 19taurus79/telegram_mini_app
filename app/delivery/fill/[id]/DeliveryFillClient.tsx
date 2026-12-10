"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import InputAddress from "@/components/MapModule/components/inputAddress/InputAddress";
import { DeliveryRequest, ClientAddress } from "@/types/types";
import { getDeliveryById, updateDeliveryData, updateClientAddress } from "@/lib/api";
import { getInitData } from "@/lib/getInitData";
import {
  buildCleanDeliveryUpdateItems,
  resolveRestoredDeliveryStatus,
  stripPickupCommentPrefix,
} from "@/lib/utils/deliveryUtils";
import { formatUkrainianPhoneNumber, isUkrainianPhoneValid } from "@/lib/phoneUtils";
import toast from "react-hot-toast";
import {
  Truck,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertTriangle,
  Calendar,
  X,
  MessageSquare,
  Package,
  MapPin,
  User,
  Phone,
  Database,
} from "lucide-react";
import css from "./DeliveryFill.module.css";

const DeliveryMiniMap = dynamic(
  () => import("@/components/MapModule/components/DeliveryMiniMap/DeliveryMiniMap"),
  { ssr: false }
);

const DEFAULT_LAT = 49.97306496577671;
const DEFAULT_LNG = 35.984652686977824;

interface Props {
  deliveryId: string;
}

interface AddressSelectPayload {
  display_name?: string;
  lat?: string | number;
  lon?: string | number;
}

function composeAddressFromClient(clientAddress: ClientAddress | null): string {
  if (!clientAddress) return "";
  if (clientAddress.region) {
    const parts: string[] = [];
    if (clientAddress.region && clientAddress.region !== "undefined") parts.push(`${clientAddress.region} обл.`);
    if (clientAddress.area && clientAddress.area !== "undefined") parts.push(`${clientAddress.area} район`);
    if (clientAddress.commune && clientAddress.commune !== "undefined") parts.push(`${clientAddress.commune} громада`);
    if (clientAddress.city && clientAddress.city !== "undefined") parts.push(clientAddress.city);
    if (parts.length > 0) return parts.join(", ");
  }
  return clientAddress.address || "";
}

export default function DeliveryFillClient({ deliveryId }: Props) {
  const [delivery, setDelivery] = useState<DeliveryRequest | null>(null);
  const [clientAddress, setClientAddress] = useState<ClientAddress | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [addressText, setAddressText] = useState("");
  const [latitude, setLatitude] = useState<number>(0);
  const [longitude, setLongitude] = useState<number>(0);
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [commentText, setCommentText] = useState("");

  const [showAddressSearch, setShowAddressSearch] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [saveAsClientDefault, setSaveAsClientDefault] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [savedStatusLabel, setSavedStatusLabel] = useState("Створено");
  const [showItems, setShowItems] = useState(false);

  // Ініціалізація Telegram WebApp
  useEffect(() => {
    if (typeof window !== "undefined" && window.Telegram?.WebApp) {
      try {
        window.Telegram.WebApp.ready?.();
        window.Telegram.WebApp.expand?.();
      } catch (err) {
        console.warn("Telegram WebApp API error:", err);
      }
    }
  }, []);

  const loadDelivery = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const initData = getInitData();
      const res = await getDeliveryById(deliveryId, initData);
      const deliv = res.delivery;
      const clientAddr = res.client_address || null;

      setDelivery(deliv);
      setClientAddress(clientAddr);

      const dbAddr = composeAddressFromClient(clientAddr);
      const delivAddrIsReal = Boolean(
        deliv.address && !deliv.address.toLowerCase().includes("самовив")
      );
      const initialAddr = delivAddrIsReal ? deliv.address : dbAddr;

      const delivHasCoords = Boolean(Number(deliv.latitude) && Number(deliv.longitude));
      const dbHasCoords = Boolean(Number(clientAddr?.latitude) && Number(clientAddr?.longitude));
      const initLat = delivHasCoords
        ? Number(deliv.latitude)
        : dbHasCoords
        ? Number(clientAddr?.latitude)
        : 0;
      const initLng = delivHasCoords
        ? Number(deliv.longitude)
        : dbHasCoords
        ? Number(clientAddr?.longitude)
        : 0;

      setAddressText(initialAddr || "");
      setLatitude(initLat);
      setLongitude(initLng);
      setShowAddressSearch(!initialAddr || !initLat || !initLng);

      setContact(deliv.contact || clientAddr?.representative || "");
      const rawPhone = deliv.phone || clientAddr?.phone1 || "";
      setPhone(rawPhone ? formatUkrainianPhoneNumber(rawPhone) : "");
      setCommentText(stripPickupCommentPrefix(deliv.comment));
      setIsConfirmed(false);
    } catch (err) {
      console.error("Failed to load delivery:", err);
      setLoadError("Не вдалося завантажити дані доставки. Перевірте доступ або повторіть спробу.");
    } finally {
      setIsLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    loadDelivery();
  }, [loadDelivery]);

  const handleAddressSelect = useCallback((data: AddressSelectPayload | null) => {
    if (!data) return;
    setAddressText(data.display_name || "");
    setLatitude(Number(data.lat) || 0);
    setLongitude(Number(data.lon) || 0);
  }, []);

  const handleMapPositionChange = useCallback((lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
  }, []);

  const handleCloseWebApp = useCallback(() => {
    if (typeof window !== "undefined" && window.Telegram?.WebApp) {
      try {
        window.Telegram.WebApp.close();
        return;
      } catch {
        // ignore
      }
    }
    window.close();
  }, []);

  const logisticianNote = useMemo(() => {
    if (!delivery?.comment || !delivery.comment.includes("[Логіст")) return null;
    const lines = delivery.comment
      .split("\n")
      .filter((line) => line.includes("[Логіст"))
      .map((line) => line.replace(/\[Логіст.*?\]:\s*/g, "").trim())
      .filter(Boolean);
    return lines.length > 0 ? lines.join("\n") : null;
  }, [delivery?.comment]);

  const hasDbPrefill = useMemo(() => {
    return Boolean(
      clientAddress &&
        (composeAddressFromClient(clientAddress) || clientAddress.representative || clientAddress.phone1)
    );
  }, [clientAddress]);

  const isFormValid = Boolean(
    addressText.trim() &&
      !addressText.toLowerCase().includes("самовив") &&
      latitude !== 0 &&
      longitude !== 0 &&
      contact.trim() &&
      isUkrainianPhoneValid(phone) &&
      isConfirmed
  );

  const handleSave = async () => {
    if (!delivery) return;

    const trimmedAddress = addressText.trim();
    const trimmedContact = contact.trim();

    if (!trimmedAddress || trimmedAddress.toLowerCase().includes("самовив")) {
      toast.error("Вкажіть актуальну адресу доставки");
      return;
    }
    if (!latitude || !longitude) {
      toast.error("Оберіть адресу через пошук або вкажіть точку на карті");
      return;
    }
    if (!trimmedContact) {
      toast.error("Вкажіть контактну особу отримувача");
      return;
    }
    if (!isUkrainianPhoneValid(phone)) {
      toast.error("Введіть коректний номер телефону (+380...)");
      return;
    }
    if (!isConfirmed) {
      toast.error("Підтвердіть актуальність адреси та контакту");
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading("Збереження даних доставки...");

    try {
      const initData = getInitData();
      const actorName = delivery.manager || "Менеджер";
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

      await updateDeliveryData(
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
          comment: commentText.trim(),
          latitude,
          longitude,
        }
      );

      if (saveAsClientDefault && clientAddress && clientAddress.id) {
        try {
          const clientPayload = {
            ...clientAddress,
            address: trimmedAddress,
            latitude,
            longitude,
            representative: trimmedContact,
            phone1: phone,
          };
          await updateClientAddress({
            id: clientAddress.id,
            clientData: clientPayload as unknown as Parameters<typeof updateClientAddress>[0]["clientData"],
            initData,
          });
        } catch (cErr) {
          console.warn("Could not save default address for client:", cErr);
        }
      }

      setSavedStatusLabel(targetStatus);
      toast.success("Дані доставки підтверджено та збережено!", { id: toastId });
      setIsSuccess(true);

      if (typeof window !== "undefined" && window.Telegram?.WebApp) {
        window.setTimeout(() => {
          try {
            window.Telegram?.WebApp?.close();
          } catch {
            // ignore
          }
        }, 2500);
      }
    } catch (err) {
      console.error("Failed to save delivery details:", err);
      toast.error("Помилка збереження даних", { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className={css.pageContainer}>
        <div className={css.centerContainer}>
          <Loader2 size={36} className={css.loadingSpinner} />
          <p style={{ color: "#94a3b8" }}>Завантаження доставки №{deliveryId}...</p>
        </div>
      </div>
    );
  }

  if (loadError || !delivery) {
    return (
      <div className={css.pageContainer}>
        <div className={css.centerContainer}>
          <AlertTriangle size={48} color="#ef4444" />
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#fff" }}>Помилка завантаження</h2>
          <p style={{ color: "#94a3b8", maxWidth: 360 }}>{loadError || "Доставку не знайдено"}</p>
          <button className={css.retryBtn} onClick={loadDelivery}>
            Спробувати знову
          </button>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className={css.pageContainer}>
        <div className={css.contentWrapper}>
          <div className={css.successCard}>
            <div className={css.successIcon}>
              <CheckCircle size={36} />
            </div>
            <h2 className={css.successTitle}>Доставку підтверджено!</h2>
            <p className={css.successDesc}>
              Заявку <b>№{delivery.id}</b> переведено на звичайну доставку зі статусом{" "}
              <b>«{savedStatusLabel}»</b>. Логісти вже бачать оновлену точку на карті.
            </p>
            <div className={css.successDetails}>
              <div>👤 Клієнт: <b>{delivery.client}</b></div>
              <div>📍 Адреса: <b>{addressText}</b></div>
              <div>📞 Отримувач: <b>{contact} ({phone})</b></div>
            </div>
            <button className={css.closeAppBtn} onClick={handleCloseWebApp}>
              Закрити Mini App
            </button>
          </div>
        </div>
      </div>
    );
  }

  const mapLat = latitude || DEFAULT_LAT;
  const mapLng = longitude || DEFAULT_LNG;

  return (
    <div className={css.pageContainer}>
      <div className={css.contentWrapper}>
        {/* Header */}
        <header className={css.header}>
          <div className={css.headerTitleBox}>
            <div className={css.brandRow}>
              <h1 className={css.pageTitle}>Підтвердження доставки</h1>
              <span className={css.idBadge}>№{delivery.id}</span>
            </div>
            <p className={css.pageSubtitle}>
              Переведення із самовивозу на звичайну доставку
            </p>
          </div>
          <button className={css.closeBtn} onClick={handleCloseWebApp} title="Закрити">
            <X size={20} />
          </button>
        </header>

        {/* Logistician Note */}
        {logisticianNote && (
          <div className={css.logisticianNote}>
            <MessageSquare size={20} className={css.noteIcon} />
            <div className={css.noteContent}>
              <span className={css.noteTitle}>Запит від логіста:</span>
              <span className={css.noteText}>{logisticianNote}</span>
            </div>
          </div>
        )}

        {/* Order Summary */}
        <div className={css.orderCard}>
          <div className={css.orderCardHeader}>
            <span className={css.clientName}>{delivery.client}</span>
            {delivery.delivery_date && (
              <span className={css.orderDate}>
                <Calendar size={14} /> {delivery.delivery_date}
              </span>
            )}
          </div>

          <div className={css.metaGrid}>
            <div className={css.metaItem}>
              <span className={css.metaLabel}>Менеджер</span>
              <span className={css.metaValue}>{delivery.manager || "—"}</span>
            </div>
            <div className={css.metaItem}>
              <span className={css.metaLabel}>Загальна вага</span>
              <span className={css.metaValue}>
                {delivery.total_weight ? `${Number(delivery.total_weight).toFixed(2)} кг` : "—"}
              </span>
            </div>
          </div>

          {delivery.items && delivery.items.length > 0 && (
            <div>
              <button
                type="button"
                className={css.itemsToggle}
                onClick={() => setShowItems((prev) => !prev)}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Package size={14} /> Товари в доставці ({delivery.items.length})
                </span>
                {showItems ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showItems && (
                <div className={css.itemsList}>
                  {delivery.items.map((item, idx) => (
                    <div key={idx} className={css.itemRow}>
                      <span className={css.itemProduct} title={item.product}>
                        {item.product}
                      </span>
                      <span className={css.itemQuantity}>{item.quantity} шт.</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Form Container */}
        <div className={css.formContainer}>
          {hasDbPrefill && (
            <div className={css.dbNoticeBanner}>
              <Database size={18} style={{ flexShrink: 0, marginTop: 2, color: "#22d3ee" }} />
              <div>
                <b>Дані підтягнуто з бази клієнта.</b> Будь ласка, перевірте адресу, точку на карті
                та контакт отримувача з клієнтом перед підтвердженням.
              </div>
            </div>
          )}

          <div className={css.fieldGroup}>
            <div className={css.fieldHeaderRow}>
              <label className={css.fieldLabel}>
                <MapPin size={15} /> Адреса вивантаження
              </label>
              <button
                type="button"
                className={css.toggleSearchBtn}
                onClick={() => setShowAddressSearch((prev) => !prev)}
              >
                {showAddressSearch ? "Сховати пошук" : "Змінити через пошук"}
              </button>
            </div>

            {showAddressSearch && (
              <div style={{ marginBottom: 6 }}>
                <InputAddress onAddressSelect={handleAddressSelect} />
              </div>
            )}

            <input
              className={css.input}
              value={addressText}
              onChange={(e) => setAddressText(e.target.value)}
              placeholder="Населений пункт, адреса / орієнтир вивантаження"
            />
          </div>

          <div className={css.fieldGroup}>
            <DeliveryMiniMap
              latitude={mapLat}
              longitude={mapLng}
              onPositionChange={handleMapPositionChange}
              height={220}
              interactive={true}
            />
            <span className={css.mapHint}>
              {latitude && longitude
                ? `Точка на карті: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (можна перетягнути маркер)`
                : "Оберіть населений пункт у пошуку або клікніть по карті для встановлення точки"}
            </span>
          </div>

          <div className={css.fieldGroup}>
            <label className={css.fieldLabel}>
              <User size={15} /> Контактна особа отримувача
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
              <Phone size={15} /> Телефон отримувача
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

          <div className={css.fieldGroup}>
            <label className={css.fieldLabel}>
              <MessageSquare size={15} /> Коментар до доставки
            </label>
            <textarea
              className={css.textarea}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Коментар менеджера (наприклад, час приймання або особливості під'їзду)..."
              rows={2}
            />
          </div>

          {clientAddress?.id && (
            <label className={css.checkboxCard}>
              <input
                type="checkbox"
                checked={saveAsClientDefault}
                onChange={(e) => setSaveAsClientDefault(e.target.checked)}
              />
              <span>Зберегти оновлену адресу та контакт у довіднику клієнта «{delivery.client}»</span>
            </label>
          )}

          <label className={`${css.checkboxCard} ${css.checkboxConfirm}`}>
            <input
              type="checkbox"
              checked={isConfirmed}
              onChange={(e) => setIsConfirmed(e.target.checked)}
            />
            <span>
              <b>Підтверджую</b>, що адреса вивантаження, точка на карті, контакт і телефон
              актуальні та погоджені з клієнтом
            </span>
          </label>
        </div>

        {/* Sticky Submit Button */}
        <div className={css.submitArea}>
          <button
            className={css.submitBtn}
            onClick={handleSave}
            disabled={isSaving || !isFormValid}
          >
            {isSaving ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Збереження...
              </>
            ) : (
              <>
                <Truck size={18} />
                Підтвердити та перевести на доставку
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
