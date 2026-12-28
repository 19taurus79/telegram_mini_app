import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { X, Send, Mail, MessageSquare, ExternalLink, Loader2, CheckCircle2, AlertCircle, FileText, Building2, RotateCcw, Minimize2, Maximize2 } from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useApplicationsStore } from "../../store/applicationsStore";
import { getInitData } from "@/lib/getInitData";
import { getAccountants, getAccountantForManager, sendDeliveryToAccountant } from "@/lib/api";
import { isCODelivery } from "@/lib/utils/deliveryUtils";
import css from "./SendAccountantDialog.module.css";

export default function SendAccountantDialog({
  isOpen,
  delivery,
  deliveries = [],
  items = [],
  onClose,
  onSuccess,
}) {
  const [mounted, setMounted] = useState(false);
  const [accountants, setAccountants] = useState([]);
  const [selectedAccountantId, setSelectedAccountantId] = useState("");
  const [channels, setChannels] = useState({ telegram: true, email: true });
  const [comment, setComment] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isMailClientOpened, setIsMailClientOpened] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");

  const updateDeliveries = useApplicationsStore((state) => state.updateDeliveries);
  const queryClient = useQueryClient();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setIsMailClientOpened(false);
      setIsMinimized(false);
      setSheetUrl("");
    }
  }, [isOpen]);

  // Групування позицій замовлень по доповненнях і клієнтах
  const groupedOrders = useMemo(() => {
    const activeItems = (items || []).filter(i => (parseFloat(i.quantity) || 0) > 0);
    const groups = {};

    activeItems.forEach(it => {
      const orderRef = (it.orderRef || it.order_ref || it.order || "—").toString().trim();
      const client = (it.client || delivery?.client || "Не вказано").toString().trim();
      const manager = (it.manager || delivery?.manager || "").toString().trim();
      const address = (it.address || delivery?.address || "").toString().trim();

      const key = `${client}___${orderRef}`;
      const itemComment = (it.comment || "").toString().trim();

      if (!groups[key]) {
        groups[key] = {
          order_ref: orderRef,
          client,
          manager,
          address,
          comment: itemComment,
          items: []
        };
      } else if (!groups[key].comment && itemComment) {
        groups[key].comment = itemComment;
      }

      const parties = (it.parties || [])
        .map(p => ({
          party: String(p.party),
          warehouse: p.warehouse ? String(p.warehouse) : "",
          moved_q: parseFloat((p.party_quantity !== "" && p.party_quantity !== undefined) ? p.party_quantity : p.moved_q) || 0
        }))
        .filter(p => p.moved_q > 0);

      groups[key].items.push({
        product: String(it.product),
        nomenclature: String(it.nomenclature || it.product),
        quantity: parseFloat(it.quantity) || 0,
        weight: parseFloat(it.weight) || 0,
        line_of_business: it.line_of_business ? String(it.line_of_business) : undefined,
        parties
      });
    });

    return Object.values(groups);
  }, [items, delivery]);

  // Унікальні клієнти, доповнення та провідний менеджер
  const uniqueClients = useMemo(() => {
    return Array.from(new Set(groupedOrders.map(o => o.client).filter(c => c && c !== "Не вказано")));
  }, [groupedOrders]);

  const uniqueOrderRefs = useMemo(() => {
    return Array.from(new Set(groupedOrders.map(o => o.order_ref).filter(r => r && r !== "—")));
  }, [groupedOrders]);

  const leadManager = useMemo(() => {
    for (const o of groupedOrders) {
      if (o.manager) return o.manager;
    }
    return delivery?.manager || "";
  }, [groupedOrders, delivery?.manager]);

  const isCO = useMemo(() => {
    const list = deliveries && deliveries.length > 0 ? deliveries : (delivery ? [delivery] : []);
    return list.some(d => d?.isCO || isCODelivery(d));
  }, [deliveries, delivery]);

  // Завантаження бухгалтерів та дефолтного/закріпленого бухгалтера
  useEffect(() => {
    if (!isOpen) return;

    let isSubscribed = true;
    const loadData = async () => {
      setIsLoading(true);
      try {
        const initData = getInitData();
        const accRes = await getAccountants(initData);
        const list = accRes?.accountants || [];
        if (isSubscribed) setAccountants(list);

        // Шукаємо закріпленого бухгалтера для менеджера замовлення
        let preselectedId = "";

        if (leadManager) {
          const mgrRes = await getAccountantForManager(leadManager, initData);
          if (mgrRes?.accountant?.id) {
            preselectedId = mgrRes.accountant.id;
          }
        }

        if (!preselectedId && list.length > 0) {
          const defaultAcc = list.find(a => a.is_default);
          preselectedId = defaultAcc ? defaultAcc.id : list[0].id;
        }

        if (isSubscribed && preselectedId) {
          setSelectedAccountantId(preselectedId);
        }
      } catch (err) {
        console.error("Error loading accountants:", err);
        toast.error("Не вдалося завантажити список бухгалтерів");
      } finally {
        if (isSubscribed) setIsLoading(false);
      }
    };

    loadData();
    return () => {
      isSubscribed = false;
    };
  }, [isOpen, leadManager]);

  const currentAccountant = useMemo(() => {
    return accountants.find(a => String(a.id) === String(selectedAccountantId)) || null;
  }, [accountants, selectedAccountantId]);

  const allDeliveryList = useMemo(() => {
    return deliveries && deliveries.length > 0 ? deliveries : (delivery ? [delivery] : []);
  }, [deliveries, delivery]);

  const sentAccountantName = useMemo(() => {
    return allDeliveryList.find(d => d.accountant_name)?.accountant_name || (currentAccountant?.name || "Бухгалтерія");
  }, [allDeliveryList, currentAccountant]);

  const sentTimeStr = useMemo(() => {
    const sentItem = allDeliveryList.find(d => d.accountant_sent_at);
    if (!sentItem?.accountant_sent_at) return "";
    try {
      const dt = new Date(sentItem.accountant_sent_at);
      return `${dt.toLocaleDateString("uk-UA")} о ${dt.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}`;
    } catch {
      return "";
    }
  }, [allDeliveryList]);

  const isAlreadySent = useMemo(() => {
    return allDeliveryList.length > 0 && allDeliveryList.every(d => Boolean(d.is_accountant_sent || d.accountant_sent_at));
  }, [allDeliveryList]);

  const isPartiallySent = useMemo(() => {
    const sentCount = allDeliveryList.filter(d => Boolean(d.is_accountant_sent || d.accountant_sent_at)).length;
    return sentCount > 0 && sentCount < allDeliveryList.length;
  }, [allDeliveryList]);

  // Ручна фіксація відправки документа без обов'язкової відправки сервером ("Документ відправлено")
  const handleMarkManualSent = async () => {
    if (!currentAccountant) {
      toast.error("Оберіть бухгалтера");
      return;
    }

    setIsSending(true);
    try {
      const initData = getInitData();
      const allDeliveryIds = Array.from(new Set(
        allDeliveryList
          .map(d => parseInt(d?.id, 10))
          .filter(id => !isNaN(id))
      ));

      const payload = {
        delivery_id: parseInt(delivery?.id || allDeliveryIds[0], 10),
        delivery_ids: allDeliveryIds,
        accountant_id: currentAccountant.id,
        channels: ["manual"],
        comment: comment.trim() || undefined,
        orders: groupedOrders,
        ttn: (Array.from(new Set(
          allDeliveryList
            .map(d => (d?.ttn || "").toString().trim())
            .filter(Boolean)
        )).join(", ")) || delivery?.ttn || undefined
      };

      const res = await sendDeliveryToAccountant(payload, initData);

      if (res && res.is_accountant_sent) {
        const nowIso = res.accountant_sent_at || new Date().toISOString();
        const accName = currentAccountant.name;

        // 1. Моментальне оновлення Zustand store
        const updatedDeliveries = allDeliveryList.map(d => ({
          ...d,
          is_accountant_sent: true,
          accountant_sent_at: nowIso,
          accountant_name: accName
        }));
        updateDeliveries(updatedDeliveries);

        // 2. Моментальне оновлення кешу React Query
        queryClient.setQueryData(['deliveries'], (oldData) => {
          if (!Array.isArray(oldData)) return oldData;
          const updatedIdsSet = new Set(allDeliveryIds);
          return oldData.map(item => {
            if (updatedIdsSet.has(parseInt(item.id, 10))) {
              return {
                ...item,
                is_accountant_sent: true,
                accountant_sent_at: nowIso,
                accountant_name: accName
              };
            }
            return item;
          });
        });

        queryClient.invalidateQueries({ queryKey: ['deliveries'] });

        toast.success(`Позначено: документ передано бухгалтеру (${currentAccountant.name}) ✓`, { duration: 4500 });
        onSuccess && onSuccess(res);
        onClose();
      } else {
        toast.error("Не вдалося зафіксувати відправку");
      }
    } catch (err) {
      console.error("Error marking accountant sent:", err);
      const detail = err?.response?.data?.detail || "Помилка при збереженні статусу";
      toast.error(detail);
    } finally {
      setIsSending(false);
    }
  };

  // Зняття статусу відправки бухгалтеру (скидання бейджа)
  const handleUnmarkSent = async () => {
    setIsSending(true);
    try {
      const initData = getInitData();
      const allDeliveryIds = Array.from(new Set(
        allDeliveryList
          .map(d => parseInt(d?.id, 10))
          .filter(id => !isNaN(id))
      ));

      const payload = {
        delivery_id: parseInt(delivery?.id || allDeliveryIds[0], 10),
        delivery_ids: allDeliveryIds,
        channels: ["unmark"],
      };

      const res = await sendDeliveryToAccountant(payload, initData);

      if (res && res.status === "ok") {
        // 1. Оновлення Zustand store: скидаємо статус
        const updatedDeliveries = allDeliveryList.map(d => ({
          ...d,
          is_accountant_sent: false,
          accountant_sent_at: null,
          accountant_name: null
        }));
        updateDeliveries(updatedDeliveries);

        // 2. Оновлення кешу React Query
        queryClient.setQueryData(['deliveries'], (oldData) => {
          if (!Array.isArray(oldData)) return oldData;
          const updatedIdsSet = new Set(allDeliveryIds);
          return oldData.map(item => {
            if (updatedIdsSet.has(parseInt(item.id, 10))) {
              return {
                ...item,
                is_accountant_sent: false,
                accountant_sent_at: null,
                accountant_name: null
              };
            }
            return item;
          });
        });

        queryClient.invalidateQueries({ queryKey: ['deliveries'] });

        toast.success("Позначку відправки бухгалтеру знято (бейдж видалено) ✓", { duration: 4000 });
        onSuccess && onSuccess(res);
        onClose();
      } else {
        toast.error("Не вдалося зняти позначку");
      }
    } catch (err) {
      console.error("Error unmarking accountant sent:", err);
      const detail = err?.response?.data?.detail || "Помилка при знятті статусу";
      toast.error(detail);
    } finally {
      setIsSending(false);
    }
  };

  // Генерація посилання mailto для відкриття поштової програми (Outlook, Thunderbird тощо)
  const handleOpenMailClient = async () => {
    if (!currentAccountant?.email) {
      toast.error("У обраного бухгалтера не вказано Email");
      return;
    }

    const allDeliveryIds = Array.from(new Set(
      allDeliveryList
        .map(d => parseInt(d?.id, 10))
        .filter(id => !isNaN(id))
    ));
    const allTtns = Array.from(new Set(
      allDeliveryList
        .map(d => (d?.ttn || "").toString().trim())
        .filter(Boolean)
    ));
    const ttn = allTtns.join(", ");

    // Спочатку створюємо посилання на інтерактивну відомість на бекенді
    let preparedSheetUrl = sheetUrl;
    if (!preparedSheetUrl) {
      setIsSending(true);
      try {
        const initData = getInitData();
        const prepRes = await sendDeliveryToAccountant(
          {
            delivery_id: parseInt(delivery?.id || allDeliveryIds[0], 10),
            delivery_ids: allDeliveryIds,
            accountant_id: currentAccountant.id,
            channels: ["prepare_sheet"],
            comment: comment.trim() || undefined,
            orders: groupedOrders,
            ttn: ttn || delivery?.ttn || undefined,
          },
          initData
        );
        if (prepRes?.sheet_url) {
          preparedSheetUrl = prepRes.sheet_url;
          setSheetUrl(prepRes.sheet_url);
        }
      } catch (err) {
        console.warn("Could not prepare interactive sheet link before mailto:", err);
      } finally {
        setIsSending(false);
      }
    }

    const isNp = allTtns.length > 0 && ttn !== "Не вказано";
    const date = delivery?.delivery_date || delivery?.date || new Date().toLocaleDateString("uk-UA");

    const clientPart = uniqueClients.length > 0 
      ? uniqueClients.slice(0, 2).join(", ") + (uniqueClients.length > 2 ? ` (+${uniqueClients.length - 2})` : "")
      : (delivery?.client || "");

    const orderPart = uniqueOrderRefs.length > 0
      ? ` [Доп: ${uniqueOrderRefs.slice(0, 2).join(", ")}${uniqueOrderRefs.length > 2 ? "..." : ""}]`
      : "";

    const mgrPart = leadManager ? ` | Менеджер: ${leadManager}` : "";
    const subject = isNp 
      ? `[Нова Пошта] Відомість: ${clientPart}${orderPart} | ТТН ${ttn}${mgrPart}`
      : isCO
      ? `[ЦО] Відомість: ${clientPart}${orderPart} | Дата: ${date}${mgrPart}`
      : `[Доставка] Відомість: ${clientPart}${orderPart} | Дата: ${date}${mgrPart}`;

    const typeStr = isNp ? "Нова Пошта" : (isCO ? "Доставка з ЦО" : "Доставка / Самовивіз");
    const ttnLine = isNp ? `- ТТН Нова Пошта: ${ttn}\n` : "";

    const orderBlocks = groupedOrders.map(ord => {
      const mgrLine = ord.manager ? `- Менеджер: ${ord.manager}\n` : "";
      const addrLine = ord.address ? `- Адреса: ${ord.address}\n` : "";
      const commentLine = ord.comment ? `- Примітка заявки: ${ord.comment}\n` : "";

      const itemsLines = ord.items.map(it => {
        const prod = it.nomenclature || it.product || "";
        const qty = it.quantity || 0;
        const pStrs = (it.parties || []).map(p => {
          if (p.warehouse) {
            return `${p.party} — ${p.moved_q} шт (склад: ${p.warehouse})`;
          }
          return `${p.party}: ${p.moved_q} шт`;
        });
        const partyPart = pStrs.length > 0 ? ` [Партії: ${pStrs.join(", ")}]` : "";
        return `  • ${prod} — ${qty} шт${partyPart}`;
      });

      const itemsText = itemsLines.length > 0 ? itemsLines.join("\n") : "  (товари не вказані)";

      return `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🏢 Клієнт: ${ord.client}
📄 Доповнення: #${ord.order_ref}
${mgrLine}${addrLine}${commentLine}Товари та складські партії:
${itemsText}`;
    });

    const allOrdersText = orderBlocks.length > 0 ? orderBlocks.join("\n\n") : "(замовлення відсутні)";

    const sheetBlock = preparedSheetUrl
      ? `Інтерактивна відомість (чекбокси, підсвітка рядків, копіювання партій у 1 клік):\n${preparedSheetUrl}\n\n`
      : "";

    let body = `Доброго дня!\n\n${sheetBlock}Інформація щодо відвантаження (${typeStr}):\n${ttnLine}- Дата: ${date}\n- Кількість заявок / доповнень: ${groupedOrders.length}\n\n${allOrdersText}\n`;

    if (comment.trim()) {
      body += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nКоментар для бухгалтера: ${comment.trim()}\n`;
    }
    body += `\n---\nЗгенеровано з додатку логістики`;

    const mailtoUrl = `mailto:${encodeURIComponent(currentAccountant.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    
    // Автоматично копіюємо весь текст листа в буфер обміну (на випадок, якщо ОС Windows обріже довгий URL)
    try {
      if (typeof navigator !== "undefined" && navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(body).catch(() => {});
      }
    } catch {
      // Ігноруємо помилки доступу до буфера
    }

    // Відкриваємо системну поштову програму (із fallback на location.href після async-запиту)
    try {
      const mailWindow = window.open(mailtoUrl, "_blank");
      if (mailWindow) {
        setTimeout(() => {
          try {
            mailWindow.close();
          } catch {}
        }, 1200);
      } else {
        window.location.href = mailtoUrl;
      }
    } catch {
      window.location.href = mailtoUrl;
    }

    setIsMailClientOpened(true);
    // Згортаємо модалку у плаваючий компактний віджет для швидкого підтвердження
    setIsMinimized(true);

    toast.success(
      preparedSheetUrl
        ? "Поштову програму відкрито! Посилання на інтерактивну відомість додано в лист."
        : "Поштову програму відкрито! Вікно згорнуто для підтвердження відправки.",
      {
        duration: 6000,
        icon: "✉️"
      }
    );
  };

  const handleSendAutomatic = async () => {
    if (!currentAccountant) {
      toast.error("Оберіть бухгалтера");
      return;
    }

    const activeChannels = [];
    if (channels.telegram) activeChannels.push("telegram");
    if (channels.email) activeChannels.push("email");

    if (activeChannels.length === 0) {
      toast.error("Оберіть хоча б один канал відправки (Telegram або Email)");
      return;
    }

    if (channels.telegram && (!currentAccountant.telegram_id || currentAccountant.telegram_id === 0)) {
      toast.error("У цього бухгалтера не вказано Telegram ID");
      return;
    }

    if (channels.email && !currentAccountant.email) {
      toast.error("У цього бухгалтера не вказано Email");
      return;
    }

    setIsSending(true);
    try {
      const initData = getInitData();
      const sanitizedItems = (items || []).map(it => ({
        product: String(it.product),
        nomenclature: String(it.nomenclature || it.product),
        quantity: parseFloat(it.quantity) || 0,
        manager: String(it.manager || delivery.manager || ""),
        client: String(it.client || delivery.client || ""),
        order_ref: String(it.orderRef || it.order || it.order_ref || ""),
        weight: parseFloat(it.weight) || 0,
        parties: (it.parties || []).map(p => ({
          party: String(p.party),
          moved_q: parseFloat((p.party_quantity !== "" && p.party_quantity !== undefined) ? p.party_quantity : p.moved_q) || 0
        })).filter(p => p.moved_q > 0),
        line_of_business: it.line_of_business ? String(it.line_of_business) : undefined
      }));

      const allDeliveryList = (deliveries && deliveries.length > 0 ? deliveries : (delivery ? [delivery] : []));
      const allDeliveryIds = Array.from(new Set(
        allDeliveryList
          .map(d => parseInt(d?.id, 10))
          .filter(id => !isNaN(id))
      ));

      const payload = {
        delivery_id: parseInt(delivery?.id || allDeliveryIds[0], 10),
        delivery_ids: allDeliveryIds,
        accountant_id: currentAccountant.id,
        channels: activeChannels,
        comment: comment.trim() || undefined,
        orders: groupedOrders,
        items: sanitizedItems,
        ttn: (Array.from(new Set(
          allDeliveryList
            .map(d => (d?.ttn || "").toString().trim())
            .filter(Boolean)
        )).join(", ")) || delivery?.ttn || undefined
      };

      const res = await sendDeliveryToAccountant(payload, initData);

      if (res && res.is_accountant_sent) {
        const nowIso = res.accountant_sent_at || new Date().toISOString();
        const accName = currentAccountant.name;

        // 1. Моментальне оновлення Zustand store (0 мс затримки для поточного логіста)
        const updatedDeliveries = allDeliveryList.map(d => ({
          ...d,
          is_accountant_sent: true,
          accountant_sent_at: nowIso,
          accountant_name: accName
        }));
        updateDeliveries(updatedDeliveries);

        // 2. Моментальне оновлення кешу React Query для уникнення мерехтіння
        queryClient.setQueryData(['deliveries'], (oldData) => {
          if (!Array.isArray(oldData)) return oldData;
          const updatedIdsSet = new Set(allDeliveryIds);
          return oldData.map(item => {
            if (updatedIdsSet.has(parseInt(item.id, 10))) {
              return {
                ...item,
                is_accountant_sent: true,
                accountant_sent_at: nowIso,
                accountant_name: accName
              };
            }
            return item;
          });
        });

        // 3. Фонова інвалідація для гарантії синхронізації з сервером
        queryClient.invalidateQueries({ queryKey: ['deliveries'] });

        let msg = `Дані надіслано бухгалтеру (${currentAccountant.name})!`;
        if (res.telegram?.success) msg += " Telegram ✓";
        if (res.email?.success) msg += " Email ✓";
        if (res.sheet_url) {
          msg += " Посилання на інтерактивну відомість створено ✓";
        }
        
        toast.success(msg, { duration: 5000 });

        if (res.warnings && res.warnings.length > 0) {
          res.warnings.forEach(w => toast(w, { icon: "⚠️" }));
        }

        onSuccess && onSuccess(res);
        onClose();
      } else if (res && !res.is_accountant_sent) {
        toast.error("Дані не відправлено: жоден із каналів (Telegram / Email) не спрацював");
        if (res.warnings && res.warnings.length > 0) {
          res.warnings.forEach(w => toast(w, { icon: "⚠️" }));
        }
      } else {
        toast.error("Не вдалося надіслати дані");
      }
    } catch (err) {
      console.error("Error sending delivery to accountant:", err);
      const detail = err?.response?.data?.detail || "Помилка при відправці";
      toast.error(detail);
    } finally {
      setIsSending(false);
    }
  };

  if (!mounted || !isOpen) return null;

  if (isMinimized) {
    return createPortal(
      <div className={css.floatingWidget}>
        <div className={css.floatingHeader}>
          <div className={css.floatingIconWrapper}>
            <Mail size={18} color="#38bdf8" />
          </div>
          <div className={css.floatingInfo}>
            <div className={css.floatingTitle}>Поштову програму відкрито</div>
            <div className={css.floatingSubtitle}>
              Бухгалтер: <strong>{currentAccountant?.name || "Бухгалтерія"}</strong>
            </div>
          </div>
          <div className={css.floatingHeaderBtns}>
            <button
              type="button"
              className={css.floatingActionBtn}
              onClick={() => setIsMinimized(false)}
              title="Розгорнути вікно"
            >
              <Maximize2 size={15} />
            </button>
            <button
              type="button"
              className={css.floatingActionBtn}
              onClick={onClose}
              title="Скасувати / Закрити"
              disabled={isSending}
            >
              <X size={15} />
            </button>
          </div>
        </div>
        <div className={css.floatingBody}>
          <div className={css.floatingHint}>
            Надішліть сформований лист в Outlook / Mail та підтвердіть статус:
          </div>
          <button
            type="button"
            className={css.floatingConfirmBtn}
            onClick={handleMarkManualSent}
            disabled={isSending}
            title="Зафіксувати відправку документа (поставити бейдж)"
          >
            {isSending ? (
              <>
                <Loader2 size={16} className={css.spin} />
                <span>Збереження...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>Документ відправлено</span>
              </>
            )}
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const headerTtns = Array.from(new Set(
    (deliveries && deliveries.length > 0 ? deliveries : [delivery])
      .map(d => (d?.ttn || "").toString().trim())
      .filter(Boolean)
  )).join(", ");

  return createPortal(
    <div
      className={css.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose();
      }}
    >
      <div className={css.modal}>
        <div className={css.header}>
          <div>
            <h3 className={css.title}>📨 Відправка даних бухгалтеру</h3>
            <div className={css.subtitle}>
              {uniqueClients.length > 1 ? (
                <>Клієнти: <strong>{uniqueClients.join(", ")}</strong></>
              ) : (
                <>Клієнт: <strong>{uniqueClients[0] || delivery?.client || "Не вказано"}</strong></>
              )}
              {headerTtns && <> · ТТН: <strong>{headerTtns}</strong></>}
              {!headerTtns && isCO && <> · Відвантаження: <strong style={{ color: "#a78bfa" }}>Центральний Офіс</strong></>}
            </div>
            {uniqueOrderRefs.length > 0 && (
              <div className={css.ordersSummary}>
                <span className={css.ordersSummaryLabel}>Доповнення ({uniqueOrderRefs.length}):</span>
                <div className={css.ordersBadges}>
                  {uniqueOrderRefs.map(ref => (
                    <span key={ref} className={css.orderRefBadge}>#{ref}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className={css.headerControls}>
            <button
              type="button"
              className={css.minimizeBtn}
              onClick={() => setIsMinimized(true)}
              title="Згорнути у плаваючий віджет"
            >
              <Minimize2 size={16} />
            </button>
            <button className={css.closeBtn} onClick={onClose} disabled={isSending} title="Закрити">
              <X size={18} />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div style={{ textAlign: "center", padding: "30px", color: "#94a3b8" }}>
            <Loader2 size={24} className="spin" style={{ animation: "spin 1s linear infinite", marginBottom: "8px" }} />
            <div>Завантаження даних бухгалтерії...</div>
          </div>
        ) : (
          <div>
            {/* Повідомлення, якщо доставка вже була передана бухгалтеру */}
            {isAlreadySent ? (
              <div className={css.alreadySentNotice}>
                <div className={css.alreadySentIcon}>
                  <CheckCircle2 size={18} color="#10b981" />
                </div>
                <div className={css.alreadySentContent}>
                  <div className={css.alreadySentTitle}>Дані вже позначені як передані бухгалтеру</div>
                  <div className={css.alreadySentMeta}>
                    Бухгалтер: <strong>{sentAccountantName}</strong> {sentTimeStr ? `(${sentTimeStr})` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className={css.unmarkBtn}
                  onClick={handleUnmarkSent}
                  disabled={isSending}
                  title="Скинути статус і прибрати бейдж 'Бухгалтеру надіслано'"
                >
                  <RotateCcw size={13} />
                  <span>Зняти позначку</span>
                </button>
              </div>
            ) : isPartiallySent ? (
              <div className={css.alreadySentNotice} style={{ background: "rgba(234, 179, 8, 0.12)", borderColor: "rgba(234, 179, 8, 0.35)" }}>
                <div className={css.alreadySentIcon}>
                  <AlertCircle size={18} color="#eab308" />
                </div>
                <div className={css.alreadySentContent}>
                  <div className={css.alreadySentTitle} style={{ color: "#fef08a" }}>Частина доставок вже відправлена</div>
                  <div className={css.alreadySentMeta}>
                    Натисніть «Документ відправлено» або «Надіслати», щоб оновити статус для всіх обраних.
                  </div>
                </div>
                <button
                  type="button"
                  className={css.unmarkBtn}
                  onClick={handleUnmarkSent}
                  disabled={isSending}
                  title="Скинути статус для всіх обраних доставок"
                >
                  <RotateCcw size={13} />
                  <span>Зняти всі позначки</span>
                </button>
              </div>
            ) : null}

            {/* Блок попереднього перегляду складу відомості */}
            {groupedOrders.length > 0 && (
              <div className={css.ordersPreviewBox}>
                <div className={css.ordersPreviewHeader}>
                  Склад відомості ({groupedOrders.length} {groupedOrders.length === 1 ? "заявка" : "заявки/доповнення"}):
                </div>
                <div className={css.ordersList}>
                  {groupedOrders.map((ord, idx) => (
                    <div key={idx} className={css.orderItemPreview}>
                      <div className={css.orderItemRow}>
                        <span className={css.orderItemClient} title={ord.client}>
                          🏢 {ord.client}
                        </span>
                        <span className={css.orderItemRef}>#{ord.order_ref}</span>
                      </div>
                      <div className={css.orderItemSub}>
                        <span>{ord.items.length} {ord.items.length === 1 ? "товар" : "товари"}</span>
                        {ord.manager && <span>· Менеджер: {ord.manager}</span>}
                      </div>
                      {ord.items.some(i => i.parties && i.parties.length > 0) && (
                        <div style={{ marginTop: "4px", fontSize: "11px", color: "#94a3b8", display: "flex", flexDirection: "column", gap: "2px" }}>
                          {ord.items.map((i, iIdx) => (
                            <div key={iIdx}>
                              <span style={{ color: "#cbd5e1" }}>{i.product}: </span>
                              {i.parties && i.parties.length > 0 ? (
                                i.parties.map((p, pIdx) => (
                                  <span key={pIdx} style={{ marginRight: "6px" }}>
                                    <code>{p.party}</code> ({p.moved_q} шт{p.warehouse ? ` · ${p.warehouse}` : ""})
                                  </span>
                                ))
                              ) : (
                                <span style={{ fontStyle: "italic", color: "#64748b" }}>партія не призначена</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {ord.comment && (
                        <div style={{ fontSize: "11px", color: "#f59e0b", display: "flex", alignItems: "center", gap: "4px" }}>
                          <span>💬</span>
                          <span>{ord.comment}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Вибір бухгалтера */}
            <div className={css.formGroup}>
              <label className={css.label}>Оберіть бухгалтера:</label>
              <select
                className={css.select}
                value={selectedAccountantId}
                onChange={(e) => setSelectedAccountantId(e.target.value)}
                disabled={isSending}
              >
                {accountants.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} {acc.is_default ? "★ (за замовчуванням)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Картка поточного бухгалтера */}
            {currentAccountant && (
              <div className={css.accountantCard}>
                <div className={css.cardRow}>
                  <span className={css.cardLabel}>
                    <Mail size={14} /> Email:
                  </span>
                  <span className={currentAccountant.email ? css.valActive : css.valInactive}>
                    {currentAccountant.email ? `${currentAccountant.email} ✓` : "Не вказано ✗"}
                  </span>
                </div>
                <div className={css.cardRow}>
                  <span className={css.cardLabel}>
                    <MessageSquare size={14} /> Telegram:
                  </span>
                  <span className={currentAccountant.telegram_id ? css.valActive : css.valInactive}>
                    {currentAccountant.telegram_id
                      ? `ID ${currentAccountant.telegram_id} ${currentAccountant.telegram_username ? `(@${currentAccountant.telegram_username})` : ""} ✓`
                      : "Не вказано ✗"}
                  </span>
                </div>
              </div>
            )}

            {/* Канали відправки */}
            <div className={css.formGroup}>
              <label className={css.label}>Канали для відправки:</label>
              <div className={css.channelsGroup}>
                <label className={css.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={css.checkbox}
                    checked={channels.telegram}
                    onChange={(e) => setChannels(prev => ({ ...prev, telegram: e.target.checked }))}
                    disabled={isSending || !currentAccountant?.telegram_id}
                  />
                  <span>Telegram {currentAccountant?.telegram_id ? "" : "(недоступно)"}</span>
                </label>

                <label className={css.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={css.checkbox}
                    checked={channels.email}
                    onChange={(e) => setChannels(prev => ({ ...prev, email: e.target.checked }))}
                    disabled={isSending || !currentAccountant?.email}
                  />
                  <span>Email {currentAccountant?.email ? "" : "(недоступно)"}</span>
                </label>
              </div>
            </div>

            {/* Додатковий коментар */}
            <div className={css.formGroup}>
              <label className={css.label}>Коментар або примітка (необов&apos;язково):</label>
              <textarea
                className={css.textarea}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Вкажіть додаткову інформацію або побажання для бухгалтерії..."
                disabled={isSending}
              />
            </div>

            {/* Повідомлення про відкриття поштового клієнта */}
            {isMailClientOpened && (
              <div className={css.mailOpenedNotice}>
                <div className={css.mailOpenedIcon}>
                  <Mail size={18} color="#38bdf8" />
                </div>
                <div className={css.mailOpenedContent}>
                  <div className={css.mailOpenedTitle}>Поштову програму відкрито!</div>
                  <div className={css.mailOpenedDesc}>
                    Відомість сформовано у вашому поштовому клієнті (Outlook / Mail), а текст також скопійовано в буфер обміну.
                    <br />
                    <strong>Надішліть лист</strong> у поштовій програмі та натисніть кнопку <strong>«Документ відправлено»</strong> нижче, щоб зафіксувати статус у системі.
                  </div>
                </div>
              </div>
            )}

            {/* Дії */}
            <div className={css.actions}>
              {currentAccountant?.email && (
                <button
                  type="button"
                  className={css.mailClientBtn}
                  onClick={handleOpenMailClient}
                  disabled={isSending}
                  title="Відкрити Outlook або вашу поштову програму за замовчуванням із заповненим текстом"
                >
                  <ExternalLink size={15} />
                  <span>Відкрити у поштовій програмі (Outlook / Mail)</span>
                </button>
              )}

              <div className={css.primaryActions}>
                <button
                  type="button"
                  className={css.cancelBtn}
                  onClick={onClose}
                  disabled={isSending}
                >
                  Скасувати
                </button>
                <button
                  type="button"
                  className={`${css.markManualBtn} ${isMailClientOpened ? css.markManualBtnHighlighted : ""}`}
                  onClick={handleMarkManualSent}
                  disabled={isSending}
                  title="Зафіксувати відправку документа (поставити бейдж без автоматичної розсилки)"
                >
                  <CheckCircle2 size={16} />
                  <span>Документ відправлено</span>
                </button>
                <button
                  type="button"
                  className={css.sendBtn}
                  onClick={handleSendAutomatic}
                  disabled={isSending || (!channels.telegram && !channels.email)}
                >
                  {isSending ? (
                    <>
                      <Loader2 size={16} className="spin" style={{ animation: "spin 1s linear infinite" }} />
                      <span>Відправка...</span>
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      <span>Надіслати бухгалтеру</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
