import { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApplicationsStore } from "../../store/applicationsStore";
import { useMapControlStore } from "../../store/mapControlStore";
import { useDisplayAddressStore } from "../../store/displayAddress";
import { getInitData } from "@/lib/getInitData";
import { updateDeliveryData, changeDeliveryDate, batchUpdateDeliveries, getDeliveryChatSummaries } from "@/lib/api";
import { useUser } from "@/store/User";
import toast from "react-hot-toast";
import css from "./bottomData.module.css";
import { Download, Printer as LucidePrinter, ChevronDown, ChevronRight, MessageCircle, AlertTriangle, Copy, Check, Box, Boxes, Zap, PlusCircle, Send, Clock, Truck } from 'lucide-react';
import DeliveryChatPanel from "../DeliveryChatPanel/DeliveryChatPanel";
import * as XLSX from 'xlsx';
import { useRouter } from "next/navigation";
import { useOrderCart } from "@/store/OrderCart";
import OrderCommentBadge from "@/components/Orders/OrderCommentBadge/OrderCommentBadge";
import OrderCommentModal from "@/components/Orders/OrderCommentModal/OrderCommentModal";
import TTNInputModal from "../TTNInputModal/TTNInputModal";
import BatchTTNModal from "../BatchTTNModal/BatchTTNModal";
import SendAccountantConfirmModal from "../SendAccountantConfirmModal/SendAccountantConfirmModal";
import NovaPoshtaDeliveryModal from "../NovaPoshtaDeliveryModal/NovaPoshtaDeliveryModal";
import ConvertToDeliveryModal from "../ConvertToDeliveryModal/ConvertToDeliveryModal";
import { isNPDelivery, isCODelivery, isWarehouseDelivery, isPickupDelivery, isAwaitingDeliveryDetails } from "@/lib/utils/deliveryUtils";


export default function BottomData({ onEditClient }) {
  const [commentModalData, setCommentModalData] = useState(null);
  const { 
    selectedClient, 
    selectedDelivery, 
    setSelectedDelivery,
    setIsEditDeliveryModalOpen,
    selectedDeliveries,
    setSelectedDeliveries,
    deliveries,
    updateDeliveries,
    multiSelectedItems,
    selectionType,
    clearMultiSelectedItems,
    removeDelivery,
    setIsPrintRequested
  } = useApplicationsStore();

  const userData = useUser(state => state.userData);
  const isGuest = userData?.is_guest;

  const [expandedClientIds, setExpandedClientIds] = useState(new Set());

  const [ttnModalData, setTtnModalData] = useState(null);
  const [batchTtnModalData, setBatchTtnModalData] = useState(null);
  const [sendAccountantPromptData, setSendAccountantPromptData] = useState(null);
  const [npModalDelivery, setNpModalDelivery] = useState(null);
  const [convertModalDelivery, setConvertModalDelivery] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const router = useRouter();

  const handleQuickOrderDelivery = (deliv) => {
    if (!deliv || !deliv.items || deliv.items.length === 0) {
      toast.error("Немає товарів для замовлення");
      return;
    }
    const { setItems, selectedItems: existingCart } = useOrderCart.getState();
    const newCartItems = [...existingCart];

    deliv.items.forEach((item, idx) => {
      const cleanProductName = (item.product || "").replace(/\s*рік\s*$/i, "").trim();
      const orderRef = (item.order_ref || item.orderRef || "").trim();
      const id = `delivery_${deliv.id}_${orderRef}_${cleanProductName}_${idx}`.trim();
      const existingIdx = newCartItems.findIndex(ci => ci.id === id || (orderRef && ci.contract_supplement === orderRef && ci.product === cleanProductName));

      const cartItemObj = {
        id,
        product: cleanProductName,
        nomenclature: item.nomenclature || cleanProductName,
        party_sign: "",
        buying_season: "",
        different: parseFloat(item.quantity) || 0,
        orders_q: item.orders_q || (parseFloat(item.quantity) || 0),
        client: deliv.client || "",
        contract_supplement: orderRef,
        manager: deliv.manager || "",
        buh: 0,
        skl: 0,
        qok: "",
        line_of_business: item.line_of_business || "ЗЗР",
      };

      if (existingIdx >= 0) {
        newCartItems[existingIdx] = cartItemObj;
      } else {
        newCartItems.push(cartItemObj);
      }
    });

    setItems(newCartItems);
    toast.success(`Завантажено ${deliv.items.length} товарів у вкладку Замовити!`);
    router.push("/bi?showSelected=true");
  };

  const handleCopyContact = useCallback((contact, phone, e, key = 'contact') => {
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth > 768 : true;

    if (isDesktop) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
    } else {
      if (e && e.target && e.target.closest && e.target.closest('a[href^="tel:"]')) {
        return;
      }
    }

    const parts = [];
    if (contact) parts.push(String(contact).trim());
    if (phone && (!contact || !String(contact).includes(String(phone).trim()))) {
      parts.push(String(phone).trim());
    }
    const textToCopy = parts.join(" ");

    if (!textToCopy) {
      toast.error("Контактні дані відсутні");
      return;
    }

    const copyText = async () => {
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(textToCopy);
        } else {
          const textArea = document.createElement("textarea");
          textArea.value = textToCopy;
          textArea.style.position = "fixed";
          textArea.style.left = "-9999px";
          document.body.appendChild(textArea);
          textArea.select();
          document.execCommand("copy");
          document.body.removeChild(textArea);
        }
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
        toast.success(`Скопійовано: ${textToCopy}`);
      } catch (err) {
        console.error("Failed to copy:", err);
        toast.error("Не вдалося скопіювати");
      }
    };

    copyText();
  }, []);

  const handleCopyText = useCallback((text, label = "Дані", e = null, key = null) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const textToCopy = (text || "").toString().trim();
    if (!textToCopy) {
      toast.error(`${label} відсутній`);
      return;
    }

    const copyAction = async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(textToCopy);
        } else if (typeof document !== 'undefined') {
          const textArea = document.createElement("textarea");
          textArea.value = textToCopy;
          textArea.style.position = "fixed";
          textArea.style.left = "-9999px";
          document.body.appendChild(textArea);
          textArea.select();
          document.execCommand("copy");
          document.body.removeChild(textArea);
        }
        if (key) {
          setCopiedKey(key);
          setTimeout(() => setCopiedKey(null), 2000);
        }

        let message = `Скопійовано: ${textToCopy}`;
        if (label === "Клієнт" || label === "Клієнта") {
          message = `Скопійовано клієнта: ${textToCopy}`;
        } else if (label === "Доповнення" || label === "Номер доповнення") {
          message = `Скопійовано номер доповнення: ${textToCopy}`;
        } else if (label) {
          message = `Скопійовано ${label.toLowerCase()}: ${textToCopy}`;
        }
        toast.success(message);
      } catch (err) {
        console.error("Failed to copy:", err);
        toast.error("Не вдалося скопіювати");
      }
    };

    copyAction();
  }, []);

  const toggleClientExpand = (clientId) => {
    setExpandedClientIds(prev => {
      const next = new Set(prev);
      if (next.has(clientId)) {
        next.delete(clientId);
      } else {
        next.add(clientId);
      }
      return next;
    });
  };

  const handleUpdateStatus = async (d, newStatus, ttn = undefined) => {
    // Якщо це заявка на склад і її беруть в роботу — вона одразу закривається (переходить у 'Виконано')
    if (newStatus === "В роботі" && (d.status === "Доставка на склад" || d.status?.toLowerCase().includes("склад"))) {
      newStatus = "Виконано";
    }

    if (newStatus === "Виконано" && isNPDelivery(d) && ttn === undefined) {
      setTtnModalData({ delivery: d, newStatus });
      return;
    }

    const wasCO = isCODelivery(d);

    try {
        const initData = getInitData();
        const deliveryId = parseInt(d.id, 10);
        if (isNaN(deliveryId)) {
            toast.error("Некоректний ID доставки");
            return;
        }

        const existingWeight = Number(d.total_weight) || 0;
        const totalDeliveryQuantity = (d.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
        const fallbackUnitWeight = (existingWeight > 0 && totalDeliveryQuantity > 0)
            ? existingWeight / totalDeliveryQuantity
            : 1.0;

        const sanitizedItems = (d.items || []).map(item => {
            const itemQty = Number(item.quantity) || 0;
            const itemW = Number(item.total_weight) || Number(item.weight) || (itemQty * fallbackUnitWeight);
            return {
                product: String(item.product),
                nomenclature: String(item.nomenclature || item.product),
                quantity: itemQty,
                manager: String(item.manager || d.manager || ""),
                client: String(item.client || d.client || ""),
                orderRef: String(item.order_ref || item.order || item.orderRef || ""),
                weight: itemW,
                parties: Array.isArray(item.parties) 
                    ? item.parties.map(p => ({
                        party: String(p.party),
                        moved_q: Number(p.party_quantity || p.moved_q) || 0,
                        warehouse: p.warehouse ? String(p.warehouse) : ""
                      }))
                    : []
            };
        });

        const calculatedItemsWeight = sanitizedItems.reduce((sum, item) => sum + item.weight, 0);
        const totalWeight = existingWeight > 0 ? existingWeight : (calculatedItemsWeight > 0 ? calculatedItemsWeight : undefined);
        const actorName = userData?.full_name_for_orders || "";
        const res = await updateDeliveryData(String(deliveryId), newStatus, sanitizedItems, totalWeight, initData, actorName, ttn);
        
        // Відображаємо попередження, якщо вони є
        if (res && res.warnings && res.warnings.length > 0) {
            res.warnings.forEach(warn => toast(warn, { icon: '⚠️', duration: 6000 }));
        }

        const isOk = res && (res.status === "success" || res.status === "ok" || res.status === newStatus);
        
        const finalWeight = totalWeight || existingWeight || (calculatedItemsWeight > 0 ? calculatedItemsWeight : 1.0);
        const updatedDeliveryObj = { ...d, status: newStatus, total_weight: finalWeight, ...(wasCO ? { isCO: true } : {}) };

        if (isOk) {
            toast.success(`Статус змінено на "${newStatus}"`);
            updateDeliveries([updatedDeliveryObj]);
        } else {
            toast.success(`Статус оновлено: "${newStatus}"`);
            updateDeliveries([updatedDeliveryObj]);
        }

        // Якщо це закриття доставки з ЦО (без ТТН), пропонуємо надіслати дані бухгалтеру
        if (newStatus === "Виконано" && wasCO) {
            setSendAccountantPromptData({
                delivery: updatedDeliveryObj,
                deliveries: [updatedDeliveryObj],
                client: d.client,
                isCO: true,
                count: 1
            });
        }
    } catch (e) {
        console.error("Error updating status:", e);
        toast.error("Помилка при зміні статусу");
    }
  };

  const handleDeleteDelivery = async (d) => {
    setDeleteConfirmTarget(null);
    try {
      const initData = getInitData();
      const res = await import("@/lib/api").then(m => m.deleteDeliveryData(String(d.id), initData));
      
      // Handle the case where the endpoint returns null on success
      if (res === null || (res && (res.status === "success" || res.status === "ok"))) {
        toast.success("Доставку видалено");
        removeDelivery(d.id);
      } else {
        toast.error("Не вдалося видалити доставку");
      }
    } catch (e) {
      console.error("Error deleting delivery:", e);
      toast.error("Помилка при видаленні доставки");
    }
  };

  const {
    areApplicationsVisible,
    areClientsVisible,
    areDeliveriesVisible,
    setEditClientRequest,
    requestedChatDeliveryId,
    setRequestedChatDeliveryId,
  } = useMapControlStore();
  const { addressData, clearAddressData } = useDisplayAddressStore();
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null); 
  const [changeDateTarget, setChangeDateTarget] = useState(null);
  const [newDate, setNewDate] = useState("");
  const [checkedDeliveryIds, setCheckedDeliveryIds] = useState(new Set());
  const [isBatchDateModalOpen, setIsBatchDateModalOpen] = useState(false);
  const [isBatchStatusModalOpen, setIsBatchStatusModalOpen] = useState(false);
  const [activeDetailTab, setActiveDetailTab] = useState("details");

  const singleDeliveryId = selectedDeliveries?.length === 1 ? selectedDeliveries[0]?.id : null;
  const effectiveInitData = getInitData();

  const { data: singleChatSummaryData } = useQuery({
    queryKey: ["deliveryChatSummaries", singleDeliveryId, effectiveInitData],
    queryFn: () => getDeliveryChatSummaries([singleDeliveryId], effectiveInitData),
    enabled: Boolean(singleDeliveryId && effectiveInitData && areDeliveriesVisible),
    staleTime: 15000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!singleDeliveryId) {
      setActiveDetailTab("details");
      return;
    }
    if (requestedChatDeliveryId && Number(requestedChatDeliveryId) === Number(singleDeliveryId)) {
      setActiveDetailTab("chat");
      setRequestedChatDeliveryId(null);
    } else {
      setActiveDetailTab("details");
    }
  }, [singleDeliveryId, requestedChatDeliveryId, setRequestedChatDeliveryId]);

  const handleChangeDeliveryDate = async (d, newDateStr) => {
    if (!newDateStr) {
      toast.error("Введіть нову дату");
      return;
    }
    setChangeDateTarget(null);
    const loadingToast = toast.loading("Зміна дати...");
    try {
      const initData = getInitData();
      const res = await changeDeliveryDate(String(d.id), newDateStr, initData);

      if (res && res.warnings && res.warnings.length > 0) {
        res.warnings.forEach(warn => toast(warn, { icon: '⚠️', duration: 6000 }));
      }

      if (res && res.status === "ok") {
        toast.success("Дату успішно змінено", { id: loadingToast });
        updateDeliveries([{ ...d, delivery_date: newDateStr }]);
      } else {
        toast.error("Не вдалося змінити дату", { id: loadingToast });
      }
    } catch (e) {
      console.error("Error changing delivery date:", e);
      toast.error("Помилка при зміні дати", { id: loadingToast });
    }
  };

  const toggleExpansion = (id, event) => {
    if (event && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      setCheckedDeliveryIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      return;
    }

    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchUpdate = async (status, date, ttnData = null) => {
    const ids = checkedDeliveryIds.size > 0 
      ? Array.from(checkedDeliveryIds) 
      : selectedDeliveries.map(d => d.id);
      
    if (ids.length === 0) return;

    const targetDeliveries = deliveries.filter(d => ids.includes(d.id));
    const coDeliveries = targetDeliveries.filter(d => isCODelivery(d));

    // Якщо статус змінюється на "Виконано", перевіряємо наявність доставок Нової Пошти
    if (status === "Виконано" && !ttnData) {
      const npDeliveries = targetDeliveries.filter(d => isNPDelivery(d));

      if (npDeliveries.length > 0) {
        setIsBatchStatusModalOpen(false);
        setBatchTtnModalData({
          deliveries: targetDeliveries,
          npDeliveries: npDeliveries,
          status: status,
          date: date
        });
        return;
      }
    }
    
    const loadingToast = toast.loading(`Оновлення ${ids.length} доставок...`);
    
    try {
      const initData = getInitData();
      const res = await batchUpdateDeliveries(ids, status, date, initData, ttnData?.ttnMap, ttnData?.commonTtn);
      
      if (res && res.warnings && res.warnings.length > 0) {
        res.warnings.forEach(warn => toast(warn, { icon: '⚠️', duration: 6000 }));
      }
      
      if (res && res.status === "ok") {
        toast.success(`Оновлено ${ids.length} доставок`, { id: loadingToast });
        
        // Оновлюємо локальний стор
        const updatedDeliveries = deliveries
          .filter(d => ids.includes(d.id))
          .map(d => {
            const newTtn = ttnData?.commonTtn || (ttnData?.ttnMap && (ttnData.ttnMap[d.id] || ttnData.ttnMap[String(d.id)])) || d.ttn;
            const wasCO = isCODelivery(d);
            return {
              ...d,
              ...(status ? { status } : {}),
              ...(date ? { delivery_date: date } : {}),
              ...(newTtn ? { ttn: newTtn } : {}),
              ...(wasCO ? { isCO: true } : {})
            };
          });
          
        updateDeliveries(updatedDeliveries);
        setCheckedDeliveryIds(new Set());
        setIsBatchDateModalOpen(false);
        setIsBatchStatusModalOpen(false);

        // Якщо оновлювалися доставки Нової Пошти з ТТН, пропонуємо загальну відомість бухгалтеру
        if (ttnData?.updatedNPDeliveries && ttnData.updatedNPDeliveries.length > 0) {
          const completedNPDeliveries = updatedDeliveries.filter(d => isNPDelivery(d));
          const allClients = Array.from(new Set(completedNPDeliveries.map(d => d.client).filter(Boolean))).join(", ");
          const allTtns = Array.from(new Set(completedNPDeliveries.map(d => d.ttn).filter(Boolean))).join(", ");
          setSendAccountantPromptData({
            deliveries: completedNPDeliveries,
            delivery: completedNPDeliveries[0],
            client: allClients,
            ttn: allTtns,
            count: completedNPDeliveries.length,
            isCO: false
          });
        } else if (status === "Виконано" && coDeliveries.length > 0) {
          // Якщо оновлювалися доставки з ЦО (без ТТН)
          const completedCODeliveries = updatedDeliveries.filter(d => coDeliveries.some(cd => cd.id === d.id));
          const allClients = Array.from(new Set(completedCODeliveries.map(d => d.client).filter(Boolean))).join(", ");
          setSendAccountantPromptData({
            deliveries: completedCODeliveries,
            delivery: completedCODeliveries[0],
            client: allClients,
            isCO: true,
            count: completedCODeliveries.length
          });
        }
      } else {
        toast.error("Помилка при пакетному оновленні", { id: loadingToast });
      }
    } catch (e) {
      console.error("Batch update error:", e);
      toast.error("Помилка при пакетному оновленні", { id: loadingToast });
    }
  };

  const selectionSummary = useMemo(() => {
    if (!multiSelectedItems || multiSelectedItems.length === 0) {
      return null;
    }

    const itemsToProcess = selectionType === 'applications' 
      ? multiSelectedItems 
      : (selectionType === 'clients' ? multiSelectedItems : []);

    // 1. Сначала группируем все по клиентам, чтобы убрать дубли
    const clientsMap = {};

    itemsToProcess.forEach(item => {
      const clientName = item.client;
      if (!clientName) return;

      if (!clientsMap[clientName]) {
        clientsMap[clientName] = {
          client: clientName,
          manager: item.address?.manager || item.manager || 'Невідомий менеджер',
          totalWeight: 0,
          count: 0,
          orders: []
        };
      }

      const clientData = clientsMap[clientName];
      
      // Добавляем заказы из агрегированных элементов (с карты)
      if (item.orders && Array.isArray(item.orders)) {
        clientData.totalWeight += item.totalWeight || 0;
        clientData.count += item.count || 0;
        item.orders.forEach(order => {
          clientData.orders.push(order);
        });
      } else if (selectionType === 'applications') {
        // RAW элемент списка (заявка)
        clientData.totalWeight += Number(item.total_weight) || item.weight || 0;
        clientData.count += 1;
        clientData.orders.push(item);
      } else if (selectionType === 'clients') {
        // RAW элемент списка/карты (клиент)
        // Чтобы клиент не отфильтровался ниже, даем ему "условный" вес или просто записываем его 
        // как 1 сущность
        clientData.count += 1;
      }
    });

    // 2. Теперь группируем уникальных клиентов по менеджерам
    const groupedByManager = {};
    let totalWeight = 0;
    let totalCount = 0;

    Object.values(clientsMap).forEach(clientData => {
      // Фильтрация: пропускаем, если нет ни заказов, ни признака выбранного клиента
      if (selectionType !== 'clients' && clientData.count === 0 && clientData.orders.length === 0) return;

      const manager = clientData.manager || 'Невідомий менеджер';

      if (!groupedByManager[manager]) {
        groupedByManager[manager] = {
          manager,
          clients: [],
          totalWeight: 0,
          totalCount: 0
        };
      }

      groupedByManager[manager].clients.push(clientData);
      groupedByManager[manager].totalWeight += clientData.totalWeight;
      groupedByManager[manager].totalCount += clientData.count;

      totalWeight += clientData.totalWeight;
      totalCount += clientData.count;
    });

    // 3. Преобразуем в массив и фильтруем пустых менеджеров
    const result = Object.values(groupedByManager).filter(m => m.clients.length > 0);

    if (result.length === 0) return null;

    return {
      groupedData: result,
      totalWeight,
      totalCount,
      totalClients: result.reduce((acc, m) => acc + m.clients.length, 0)
    };
  }, [multiSelectedItems, selectionType]);

  const handleExport = () => {
    if (!selectionSummary) return;

    const dataForSheet = selectionSummary.groupedData.flatMap(managerData =>
        managerData.clients.flatMap(clientData =>
            clientData.orders.map(order => ({
                'Менеджер': managerData.manager,
                'Клієнт': clientData.client,
                'Номер заявки': order.contract_supplement,
                'Товар': order.nomenclature,
                'Кількість': formatQuantity(order.different),
                'Вага (кг)': order.total_weight || 0
            }))
        )
    );

    const ws = XLSX.utils.json_to_sheet(dataForSheet);

    ws['!cols'] = [
        { wch: 30 }, // Менеджер
        { wch: 40 }, // Клієнт
        { wch: 20 }, // Номер заявки
        { wch: 50 }, // Товар
        { wch: 10 }, // Кількість
        { wch: 10 }  // Вага (кг)
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Виділення');

    XLSX.writeFile(wb, 'selection.xlsx');
  };

  const handlePrint = () => {
    const printContent = document.getElementById('print-only-section');
    if (printContent) {
      const newWindow = window.open('', '', 'height=800,width=1000');
      newWindow.document.write('<html><head><title>Друк виділення</title>');
      newWindow.document.write('<style>body{font-family:sans-serif;padding:20px} table{width:100%;border-collapse:collapse;margin-bottom:20px} th,td{border:1px solid #ddd;padding:8px;text-align:left} .nested-table{margin-top:5px;border:none;width:100%} .nested-table th, .nested-table td {border: 1px solid #eee; font-size: 0.9em;} h3 {margin-top: 20px; margin-bottom: 10px; background: #f5f5f5; padding: 5px;}</style>');
      newWindow.document.write('</head><body>');
      newWindow.document.write(printContent.innerHTML);
      newWindow.document.write('</body></html>');
      newWindow.document.close();
      newWindow.print();
    }
  };

  const renderItems = (items) => {
    if (!items || items.length === 0) return null;
    return (
      <div className={css.itemsList}>
        {items.map((item, idx) => {
          const orderRef = (item.order_ref || item.orderRef || item.order || "").toString().trim();
          const copyKey = `item_ref_${idx}_${orderRef}`;
          return (
            <div key={idx} className={css.itemRow}>
              <div className={css.itemProductRow}>
                <div className={css.itemNameCol}>
                  <div className={css.itemName}>
                    {(item.product || "").replace(/\s*рік\s*$/i, "").trim()}
                  </div>
                  {orderRef && (
                    <div 
                      className={css.supplementBadge}
                      onClick={(e) => handleCopyText(orderRef, 'Номер доповнення', e, copyKey)}
                      title="Натисніть, щоб скопіювати номер доповнення"
                      role="button"
                      tabIndex={0}
                    >
                      <span className={css.supplementBadgeLabel}>Доповнення:</span>
                      <span className={css.supplementBadgeValue}>{orderRef}</span>
                      <span className={css.supplementCopyBtn} aria-label="Скопіювати номер доповнення">
                        {copiedKey === copyKey ? (
                          <Check size={12} style={{ color: 'var(--accent-green)' }} />
                        ) : (
                          <Copy size={12} />
                        )}
                      </span>
                    </div>
                  )}
                </div>
                <div className={css.itemTotalQuantity}>{item.quantity}</div>
              </div>
              
              {item.parties && item.parties.length > 0 && (
                <div className={css.partiesList}>
                  {item.parties.map((p, pIdx) => (
                    <div key={pIdx} className={css.partyItem}>
                      <span className={css.partyLabel}>Партія: {p.party}{p.warehouse ? ` (${p.warehouse})` : ""}</span>
                      <span className={css.partyAmount}>{p.party_quantity !== undefined ? p.party_quantity : (p.moved_q || 0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (selectionSummary) {
    return (
      <div className={css.container}>
        <div className={css.selectionHeader}>
          <h2 className={css.title}>Зведення по виділенню</h2>
          <button onClick={clearMultiSelectedItems} className={css.closeButton}>×</button>
        </div>
        <div className={css.selectionTotals}>
          <div>Всього клієнтів: <strong>{selectionSummary.totalClients}</strong></div>
          <div>Всього заявок: <strong>{selectionSummary.totalCount}</strong></div>
          <div>Загальна вага: <strong>{selectionSummary.totalWeight.toFixed(2)} кг</strong></div>
        </div>
        <div className={css.selectionActions}>
          <button onClick={handleExport} className={css.actionButton}><Download size={16} /> Експорт в XLSX</button>
          <button onClick={handlePrint} className={css.actionButton}><LucidePrinter size={16} /> Друк</button>
        </div>
        
        {/* Видимая часть (аккордеон) */}
        <div className={css.selectionDetails}>
          {selectionSummary.groupedData.map(managerData => (
            <div key={managerData.manager} className={css.managerGroup}>
              <h3 className={css.managerName}>{managerData.manager}</h3>
              <table className={css.selectionTable}>
                <thead>
                  <tr>
                    <th style={{width: '50px'}}></th>
                    <th>Клієнт</th>
                    <th>К-ть заявок</th>
                    <th>Вага (кг)</th>
                  </tr>
                </thead>
                <tbody>
                  {managerData.clients.map(client => (
                    <>
                      <tr key={client.client} onClick={() => toggleClientExpand(client.client)} style={{cursor: 'pointer'}}>
                        <td>{expandedClientIds.has(client.client) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                        <td>{client.client}</td>
                        <td>{client.count}</td>
                        <td>{client.totalWeight.toFixed(2)}</td>
                      </tr>
                      {expandedClientIds.has(client.client) && (
                        <tr className={css.nestedRow}>
                          <td colSpan="4">
                            <table className={css.nestedTable}>
                              <thead>
                                <tr>
                                  <th>Доповнення</th>
                                  <th>Номенклатура</th>
                                  <th>Кількість</th>
                                </tr>
                              </thead>
                              <tbody>
                                {client.orders.map(order => (
                                  <tr key={order.id}>
                                    <td>{order.contract_supplement}</td>
                                    <td>{order.nomenclature}</td>
                                    <td>{formatQuantity(order.different)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan="2"><strong>Всього по менеджеру:</strong></td>
                    <td><strong>{managerData.totalCount}</strong></td>
                    <td><strong>{managerData.totalWeight.toFixed(2)}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}
        </div>

        {/* Скрытая часть для печати (все раскрыто) */}
        <div id="print-only-section" style={{ display: 'none' }}>
          <h2>Зведення по виділенню</h2>
          <div style={{ marginBottom: '20px', borderBottom: '1px solid #ccc', paddingBottom: '10px' }}>
             Всього клієнтів: <strong>{selectionSummary.totalClients}</strong> | 
             Всього заявок: <strong>{selectionSummary.totalCount}</strong> | 
             Загальна вага: <strong>{selectionSummary.totalWeight.toFixed(2)} кг</strong>
          </div>
          {selectionSummary.groupedData.map(managerData => (
            <div key={managerData.manager}>
              <h3>{managerData.manager}</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '20px' }}>
                <thead>
                  <tr>
                    <th style={{ border: '1px solid #ddd', padding: '8px', textAlign: 'left' }}>Клієнт</th>
                    <th style={{ border: '1px solid #ddd', padding: '8px', textAlign: 'left' }}>Деталі замовлення</th>
                    <th style={{ border: '1px solid #ddd', padding: '8px', textAlign: 'left' }}>Всього</th>
                  </tr>
                </thead>
                <tbody>
                  {managerData.clients.map(client => (
                    <tr key={client.client}>
                      <td style={{ border: '1px solid #ddd', padding: '8px', verticalAlign: 'top' }}>
                        <strong>{client.client}</strong>
                      </td>
                      <td style={{ border: '1px solid #ddd', padding: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr>
                              <th style={{ borderBottom: '1px solid #eee', textAlign: 'left', fontSize: '0.9em' }}>Доповнення</th>
                              <th style={{ borderBottom: '1px solid #eee', textAlign: 'left', fontSize: '0.9em' }}>Товар</th>
                              <th style={{ borderBottom: '1px solid #eee', textAlign: 'left', fontSize: '0.9em' }}>К-ть</th>
                            </tr>
                          </thead>
                          <tbody>
                            {client.orders.map(order => (
                              <tr key={order.id}>
                                <td style={{ padding: '4px', fontSize: '0.9em' }}>{order.contract_supplement}</td>
                                <td style={{ padding: '4px', fontSize: '0.9em' }}>{order.nomenclature}</td>
                                <td style={{ padding: '4px', fontSize: '0.9em' }}>{formatQuantity(order.different)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                      <td style={{ border: '1px solid #ddd', padding: '8px', verticalAlign: 'top' }}>
                        <div>К-ть: {client.count}</div>
                        <div>Вага: {client.totalWeight.toFixed(2)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan="2"><strong>Всього по менеджеру:</strong></td>
                    <td style={{ border: '1px solid #ddd', padding: '8px', fontWeight: 'bold' }}>
                      <div>{managerData.totalCount} шт</div>
                      <div>{managerData.totalWeight.toFixed(2)} кг</div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}
        </div>

      </div>
    );
  }

  if (areDeliveriesVisible) {
    if (!selectedDeliveries || selectedDeliveries.length === 0) {
      return (
        <div className={css.container}>
          <p className={css.emptyMessage}>Оберіть доставку на карті або у списку</p>
        </div>
      );
    }
    if (selectedDeliveries.length > 1) {
      const totalWeight = selectedDeliveries.reduce((sum, d) => sum + (d.total_weight || 0), 0);
      const groupingByClient = {};
      selectedDeliveries.forEach(d => {
        if (!groupingByClient[d.client]) {
          groupingByClient[d.client] = { weight: 0, deliveries: [] };
        }
        groupingByClient[d.client].weight += d.total_weight || 0;
        groupingByClient[d.client].deliveries.push(d);
      });
      return (
        <div className={css.container}>
          <div className={css.deliveryHeader}>
            <div className={css.deliveryTitleBox}>
              <h2 className={css.title} style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>📊 Сводка: {selectedDeliveries.length} достав.</h2>
              <div className={css.itemTotalQuantity} style={{ fontSize: '1.1em' }}>
                Всього: {totalWeight.toFixed(2)} кг
              </div>
            </div>
            <div className={css.deliveryActionsBox}>
              <div style={{ display: 'flex', gap: '8px', marginRight: '16px', borderRight: '1px solid #ccc', paddingRight: '16px' }}>
                <button 
                  className={`${css.deliveryEditBtn} ${css.btnGreen}`} 
                  onClick={() => setIsBatchStatusModalOpen(true)}
                  title={checkedDeliveryIds.size > 0 ? `Змінити статус обраним (${checkedDeliveryIds.size})` : `Змінити статус ВСІМ (${selectedDeliveries.length})`}
                >
                  🔄 Статус (масово)
                </button>
                <button 
                  className={`${css.deliveryEditBtn} ${css.btnBlue}`} 
                  onClick={() => { setIsBatchDateModalOpen(true); setNewDate(""); }}
                  title={checkedDeliveryIds.size > 0 ? `Змінити дату обраним (${checkedDeliveryIds.size})` : `Змінити дату ВСІМ (${selectedDeliveries.length})`}
                >
                  📅 Дата (масово)
                </button>
                {checkedDeliveryIds.size > 0 && <button className={css.deliveryEditBtn} onClick={() => setCheckedDeliveryIds(new Set())} style={{ background: '#eee', color: '#333' }}>Скинути ({checkedDeliveryIds.size})</button>}
              </div>
              <button 
                className={css.deliveryEditBtn} 
                onClick={() => setIsEditDeliveryModalOpen(true)}
                title="Комплектація та аналітика обраних доставок"
              >
                <Boxes size={14} /> Комплектація
              </button>
            </div>
          </div>
          <div className={css.ordersContainer}>
            {Object.entries(groupingByClient).map(([client, data]) => (
              <div key={client} className={css.contractGroup}>
                <div className={css.itemProductRow} style={{ borderBottom: 'none' }}>
                  <h3 
                    className={css.contractNumber} 
                    style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                    onClick={(e) => handleCopyText(client, 'Клієнта', e, `multi_client_${client}`)}
                    title="Натисніть, щоб скопіювати клієнта"
                  >
                    <span>{client}</span>
                    <span className={css.copyContactBtn} aria-label="Скопіювати клієнта">
                      {copiedKey === `multi_client_${client}` ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </span>
                  </h3>
                  <div className={css.itemTotalQuantity}>{data.weight.toFixed(2)} кг</div>
                </div>
                <div className={css.deliverySubList}>
                  {data.deliveries.map(d => (
                    <div key={d.id} className={`${css.multiDeliveryBox} ${checkedDeliveryIds.has(d.id) ? css.checkedDelivery : ""}`}>
                      <div className={css.accordionHeader} onClick={(e) => toggleExpansion(d.id, e)}>
                        <div className={css.partyItem} style={{ opacity: 1, width: '100%', marginBottom: expandedIds.has(d.id) ? '8px' : 0 }}>
                          <span className={css.partyLabel} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {expandedIds.has(d.id) ? '▼' : '▶'} {checkedDeliveryIds.has(d.id) ? '✅ ' : ''}ID: {d.id} | {isWarehouseDelivery(d) ? `Склад: ${d.target_warehouse || (d.address?.replace(/^Склад:\s*/i, "") || d.address)}` : d.address}
                            <span className={`${css.statusBadge} ${d.status === "Створено" || d.status === "created" ? css.statusCreated : d.status === "В роботі" || d.status === "inprogress" ? css.statusInProgress : d.status === "Виконано" || d.status === "completed" ? css.statusCompleted : d.status?.toLowerCase().includes("потрібні дані") ? css.statusAwaiting : d.status?.toLowerCase().includes("цо") ? css.statusCO : d.status?.toLowerCase().includes("склад") ? css.statusWarehouse : d.status?.toLowerCase().includes("самовивіз") ? css.statusPickup : d.status?.toLowerCase().includes("нова пошт") || d.status?.toLowerCase().includes("нп") ? css.statusNP : ""}`}>{d.status}</span>
                            {d.is_accountant_sent === true && (
                              <span 
                                className={css.accountantBadge}
                                style={{ fontSize: '10px', padding: '2px 8px' }}
                                title={`Дані для виписки передано бухгалтеру (${d.accountant_name || 'Бухгалтерія'})${d.accountant_sent_at ? ` о ${new Date(d.accountant_sent_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                              >
                                📑 Бухгалтеру надіслано
                              </span>
                            )}
                          </span>
                          <span className={css.partyAmount}>{d.total_weight?.toFixed(2)} кг</span>
                        </div>
                      </div>
                      {expandedIds.has(d.id) && (
                        <div className={css.accordionContent}>
                            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                              {!isGuest && (
                                <>
                                  {d.status !== "Виконано" && (
                                    <button 
                                      className={css.deliveryEditBtn} 
                                      onClick={(e) => { 
                                        e.stopPropagation(); 
                                        setSelectedDelivery(d);
                                        setSelectedDeliveries([d]);
                                        setIsEditDeliveryModalOpen(true); 
                                      }} 
                                      style={{ fontSize: '0.8em', padding: '4px 12px' }} 
                                      title="Комплектація доставки"
                                    >
                                      <Boxes size={12} /> Комплектація
                                    </button>
                                  )}
                                  {d.status !== "Виконано" && !isWarehouseDelivery(d) && (
                                    <button 
                                      className={`${css.deliveryEditBtn} ${css.btnCO}`} 
                                      onClick={(e) => { e.stopPropagation(); handleUpdateStatus(d, "Доставка з ЦО на клієнта"); }} 
                                      style={{ fontSize: '0.8em', padding: '4px 12px' }}
                                    >
                                      Доставка з ЦО
                                    </button>
                                  )}
                                  {d.status !== "Виконано" && !isNPDelivery(d) && !isWarehouseDelivery(d) && (
                                    <button 
                                      className={`${css.deliveryEditBtn} ${css.btnNP}`} 
                                      onClick={(e) => { e.stopPropagation(); setNpModalDelivery(d); }} 
                                      style={{ fontSize: '0.8em', padding: '4px 12px' }}
                                      title="Перевести доставку на Нову Пошту"
                                    >
                                      <Box size={12} /> Нова Пошта
                                    </button>
                                  )}
                                  {d.status !== "Виконано" && (isPickupDelivery(d) || isAwaitingDeliveryDetails(d)) && (
                                    <button
                                      className={`${css.deliveryEditBtn} ${css.btnConvertDelivery}`}
                                      onClick={(e) => { e.stopPropagation(); setConvertModalDelivery(d); }}
                                      style={{ fontSize: '0.8em', padding: '4px 12px' }}
                                      title="Перевести самовивіз на звичайну доставку з уточненням адреси та контакту"
                                    >
                                      <Truck size={12} /> {isAwaitingDeliveryDetails(d) ? "Дані доставки" : "На доставку"}
                                    </button>
                                  )}
                                  {d.status === "Виконано" ? (
                                    <button className={`${css.deliveryEditBtn} ${css.btnOrange}`} onClick={(e) => { e.stopPropagation(); handleUpdateStatus(d, "В роботі"); }} style={{ fontSize: '0.8em', padding: '4px 12px' }}>
                                      В роботі
                                    </button>
                                  ) : (
                                    <>
                                      {d.status !== "В роботі" && d.status !== "inprogress" && (
                                        <button 
                                          className={`${css.deliveryEditBtn} ${css.btnOrange}`} 
                                          onClick={(e) => { e.stopPropagation(); handleUpdateStatus(d, d.status === "Доставка на склад" ? "Виконано" : "В роботі"); }} 
                                          style={{ fontSize: '0.8em', padding: '4px 12px' }}
                                          title={d.status === "Доставка на склад" ? "Взяти в роботу (закриє заявку)" : "Взяти в роботу"}
                                        >
                                          <Zap size={12} /> {d.status === "Доставка на склад" ? "В роботу (Закрити)" : "В роботі"}
                                        </button>
                                      )}
                                      <button className={`${css.deliveryEditBtn} ${css.btnGreen}`} onClick={(e) => { e.stopPropagation(); handleUpdateStatus(d, "Виконано"); }} style={{ fontSize: '0.8em', padding: '4px 12px' }}>
                                        <Check size={12} /> Виконано
                                      </button>
                                    </>
                                  )}
                                  {d.status !== "Виконано" && <button className={`${css.deliveryEditBtn} ${css.btnBlue}`} onClick={(e) => { e.stopPropagation(); setChangeDateTarget(d); setNewDate(d.delivery_date || ""); }} style={{ fontSize: '0.8em', padding: '4px 12px' }}>Змінити дату</button>}
                                  {d.status !== "Виконано" && <button className={css.deleteBtnSmall} onClick={(e) => { e.stopPropagation(); setDeleteConfirmTarget(d); }}>Видалити</button>}
                                </>
                              )}
                           </div>
                           {renderItems(d.items)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {deleteConfirmTarget && (
            <div className={css.confirmOverlay} onClick={() => setDeleteConfirmTarget(null)}>
              <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
                <h4>Видалення доставки</h4>
                <p>Ви впевнені, що хочете видалити доставку №{deleteConfirmTarget.id}?</p>
                <div className={css.confirmActions}>
                  <button className={css.confirmCancel} onClick={() => setDeleteConfirmTarget(null)}>Скасувати</button>
                  <button className={css.deleteBtn} onClick={() => handleDeleteDelivery(deleteConfirmTarget)}>Видалити</button>
                </div>
              </div>
            </div>
          )}
          {changeDateTarget && (
            <div className={css.confirmOverlay} onClick={() => setChangeDateTarget(null)}>
              <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
                <h4>Зміна дати доставки №{changeDateTarget.id}</h4>
                <p style={{ marginBottom: '10px' }}>Виберіть нову дату для доставки:</p>
                <input 
                  type="date" 
                  value={newDate} 
                  onChange={(e) => setNewDate(e.target.value)} 
                  style={{ padding: '8px', marginBottom: '15px', width: '100%', border: '1px solid #ccc', borderRadius: '4px' }}
                />
                <div className={css.confirmActions}>
                  <button className={css.confirmCancel} onClick={() => setChangeDateTarget(null)}>Скасувати</button>
                  <button className={`${css.deliveryEditBtn} ${css.btnBlue}`} onClick={() => handleChangeDeliveryDate(changeDateTarget, newDate)}>Зберегти</button>
                </div>
              </div>
            </div>
          )}
          {isBatchDateModalOpen && (
            <div className={css.confirmOverlay} onClick={() => setIsBatchDateModalOpen(false)}>
              <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
                <h4>Групова зміна дати ({checkedDeliveryIds.size || selectedDeliveries.length} дост.)</h4>
                <p style={{ marginBottom: '10px' }}>Вкажіть нову дату:</p>
                <input 
                  type="date" 
                  value={newDate} 
                  onChange={(e) => setNewDate(e.target.value)} 
                  style={{ padding: '8px', marginBottom: '15px', width: '100%', border: '1px solid #ccc', borderRadius: '4px' }}
                />
                <div className={css.confirmActions}>
                  <button className={css.confirmCancel} onClick={() => setIsBatchDateModalOpen(false)}>Скасувати</button>
                  <button className={`${css.deliveryEditBtn} ${css.btnBlue}`} onClick={() => handleBatchUpdate(null, newDate)}>Оновити</button>
                </div>
              </div>
            </div>
          )}
          {isBatchStatusModalOpen && (
            <div className={css.confirmOverlay} onClick={() => setIsBatchStatusModalOpen(false)}>
              <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
                <h4>Групова зміна статусу ({checkedDeliveryIds.size || selectedDeliveries.length} дост.)</h4>
                <p style={{ marginBottom: '15px' }}>Виберіть новий статус:</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button className={`${css.deliveryEditBtn} ${css.btnGreen}`} onClick={() => handleBatchUpdate("Виконано", null)}>✓ Виконано</button>
                  <button className={`${css.deliveryEditBtn} ${css.btnOrange}`} onClick={() => handleBatchUpdate("В роботі", null)}>⚡ В роботі</button>
                  <button className={`${css.deliveryEditBtn} ${css.btnCO}`} onClick={() => handleBatchUpdate("Доставка з ЦО на клієнта", null)}>🏢 Доставка з ЦО</button>
                  <button className={`${css.deliveryEditBtn}`} style={{ background: '#94a2b8', color: 'white' }} onClick={() => handleBatchUpdate("Створено", null)}>📄 Створено</button>
                </div>
                <div className={css.confirmActions} style={{ marginTop: '20px' }}>
                  <button className={css.confirmCancel} onClick={() => setIsBatchStatusModalOpen(false)} style={{ width: '100%' }}>Скасувати</button>
                </div>
              </div>
            </div>
          )}
          <NovaPoshtaDeliveryModal
            isOpen={!!npModalDelivery}
            onClose={() => setNpModalDelivery(null)}
            delivery={npModalDelivery}
          />
          <ConvertToDeliveryModal
            isOpen={!!convertModalDelivery}
            onClose={() => setConvertModalDelivery(null)}
            delivery={convertModalDelivery}
          />
        </div>
      );
    }
    const delivery = selectedDeliveries[0];
    const isCompleted = delivery.status === "Виконано";
    const singleChatSummary = singleChatSummaryData?.summaries?.[delivery.id] || null;
    const chatUnreadCount = singleChatSummary?.unread_count || 0;
    const chatTotalCount = singleChatSummary?.total_count || 0;
    const uniqueOrderRefs = Array.from(
      new Set(
        (delivery.items || [])
          .map(it => (it.order_ref || it.orderRef || it.order || "").toString().trim())
          .filter(Boolean)
      )
    );
    return (
      <div className={css.container}>
        <div className={css.infoCard}>
          <div className={css.deliveryHeader}>
            <div className={css.deliveryTitleBox}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 className={css.title} style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>Доставка: {delivery.client}</span>
                  {delivery.client && (
                    <button
                      type="button"
                      className={css.titleCopyBtn}
                      onClick={(e) => handleCopyText(delivery.client, 'Клієнта', e, 'title_client')}
                      title="Скопіювати назву клієнта"
                      aria-label="Скопіювати клієнта"
                    >
                      {copiedKey === 'title_client' ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                      <span className={css.copyBtnText}>Клієнт</span>
                    </button>
                  )}
                </h2>
                <span className={`${css.statusBadge} ${delivery.status === "Створено" || delivery.status === "created" ? css.statusCreated : delivery.status === "В роботі" || delivery.status === "inprogress" ? css.statusInProgress : delivery.status === "Виконано" || delivery.status === "completed" ? css.statusCompleted : delivery.status?.toLowerCase().includes("потрібні дані") ? css.statusAwaiting : delivery.status?.toLowerCase().includes("цо") ? css.statusCO : delivery.status?.toLowerCase().includes("склад") ? css.statusWarehouse : delivery.status?.toLowerCase().includes("самовивіз") ? css.statusPickup : delivery.status?.toLowerCase().includes("нова пошт") || delivery.status?.toLowerCase().includes("нп") ? css.statusNP : ""}`}>{delivery.status}</span>
                {delivery.is_accountant_sent === true && (
                  <span 
                    className={css.accountantBadge}
                    title={`Дані для виписки передано бухгалтеру (${delivery.accountant_name || 'Бухгалтерія'})${delivery.accountant_sent_at ? ` ${new Date(delivery.accountant_sent_at).toLocaleDateString('uk-UA')} ${new Date(delivery.accountant_sent_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                  >
                    📑 Бухгалтеру надіслано
                  </span>
                )}
              </div>
            </div>
          </div>
          
          {!isGuest && (
            <div className={css.deliveryActionsRow}>
              <div className={css.deliveryPrimaryActions}>
                {isCompleted ? (
                  <button className={`${css.deliveryActionPrimary} ${css.primaryOrange}`} onClick={() => handleUpdateStatus(delivery, "В роботі")}>
                    Повернути до "В роботі"
                  </button>
                ) : (
                  <>
                    {delivery.status !== "В роботі" && delivery.status !== "inprogress" && (
                      <button 
                        className={`${css.deliveryActionPrimary} ${css.primaryOrange}`} 
                        onClick={() => handleUpdateStatus(delivery, delivery.status === "Доставка на склад" ? "Виконано" : "В роботі")}
                        title={delivery.status === "Доставка на склад" ? "Взяти в роботу (закриє заявку)" : "Взяти в роботу"}
                      >
                        <Zap size={14} /> {delivery.status === "Доставка на склад" ? "В роботу (Закрити)" : "Взяти в роботу"}
                      </button>
                    )}
                    <button className={`${css.deliveryActionPrimary} ${css.primaryGreen}`} onClick={() => handleUpdateStatus(delivery, "Виконано")}>
                      <Check size={14} /> Позначити виконаним
                    </button>
                  </>
                )}
              </div>
              <div className={css.deliverySecondaryActions}>
                <button 
                  className={css.deliveryEditBtn} 
                  onClick={() => setIsEditDeliveryModalOpen(true)}
                  title="Комплектація та аналітика замовлень доставки"
                >
                  <Boxes size={14} /> Комплектація
                </button>
                <button
                  type="button"
                  className={`${css.deliveryEditBtn} ${css.btnChatTg}`}
                  onClick={() => setActiveDetailTab("chat")}
                  title="Відкрити переписку з менеджером у Telegram"
                >
                  <Send size={14} /> Чат з менеджером
                  {chatUnreadCount > 0 && (
                    <span className={css.chatUnreadBadge}>{chatUnreadCount}</span>
                  )}
                </button>
                {!isCompleted && (
                  <button 
                    className={`${css.deliveryEditBtn} ${css.btnBi}`} 
                    onClick={() => handleQuickOrderDelivery(delivery)}
                    title="Замовити товари цієї доставки у вкладці Замовити (BI)"
                  >
                    <PlusCircle size={14} /> Замовити
                  </button>
                )}
                {!isCompleted && !isWarehouseDelivery(delivery) && (
                  <button 
                    className={`${css.deliveryEditBtn} ${css.btnCO}`} 
                    onClick={() => handleUpdateStatus(delivery, "Доставка з ЦО на клієнта")}
                    title="Оформити доставку напряму з Центрального Офісу"
                  >
                    Доставка з ЦО
                  </button>
                )}
                {!isCompleted && !isNPDelivery(delivery) && !isWarehouseDelivery(delivery) && (
                  <button 
                    className={`${css.deliveryEditBtn} ${css.btnNP}`} 
                    onClick={() => setNpModalDelivery(delivery)}
                    title="Перевести доставку на Нову Пошту та заповнити дані"
                  >
                    <Box size={14} /> Нова Пошта
                  </button>
                )}
                {!isCompleted && (isPickupDelivery(delivery) || isAwaitingDeliveryDetails(delivery)) && (
                  <button
                    className={`${css.deliveryEditBtn} ${css.btnConvertDelivery}`}
                    onClick={() => setConvertModalDelivery(delivery)}
                    title="Перевести самовивіз на звичайну доставку з уточненням адреси та контакту"
                  >
                    <Truck size={14} /> {isAwaitingDeliveryDetails(delivery) ? "Уточнити дані доставки" : "Змінити на доставку"}
                  </button>
                )}
                {!isCompleted && <button className={`${css.deliveryEditBtn} ${css.btnBlue}`} onClick={() => { setChangeDateTarget(delivery); setNewDate(delivery.delivery_date || ""); }}>Змінити дату</button>}
                {!isCompleted && <button className={css.deleteBtn} onClick={() => setDeleteConfirmTarget(delivery)}>Видалити</button>}
              </div>
            </div>
          )}
          
          {isGuest && (
            <div className={css.deliveryActionsRow}>
              <button 
                className={css.deliveryEditBtn} 
                onClick={() => setIsEditDeliveryModalOpen(true)}
                title="Комплектація та перегляд деталей доставки"
              >
                <Boxes size={14} /> Комплектація
              </button>
            </div>
          )}

          {/* Вкладки: Реквізити / Переписка TG / Вся хронологія (Варіант А) */}
          <div className={css.detailTabsBar}>
            <button
              type="button"
              className={`${css.detailTabBtn} ${activeDetailTab === "details" ? css.detailTabActive : ""}`}
              onClick={() => setActiveDetailTab("details")}
            >
              Реквізити і товари
            </button>
            <button
              type="button"
              className={`${css.detailTabBtn} ${activeDetailTab === "chat" ? css.detailTabActiveTg : ""}`}
              onClick={() => setActiveDetailTab("chat")}
            >
              <MessageCircle size={13} />
              <span>Переписка TG</span>
              {chatUnreadCount > 0 ? (
                <span className={css.chatUnreadBadge}>{chatUnreadCount}</span>
              ) : chatTotalCount > 0 ? (
                <span className={css.chatCountBadge}>{chatTotalCount}</span>
              ) : null}
            </button>
            <button
              type="button"
              className={`${css.detailTabBtn} ${activeDetailTab === "history" ? css.detailTabActive : ""}`}
              onClick={() => setActiveDetailTab("history")}
            >
              <Clock size={13} />
              <span>Хронологія</span>
            </button>
          </div>

          {activeDetailTab === "details" && singleChatSummary?.last_message_text && (
            <div
              className={css.lastChatPreviewBanner}
              onClick={() => setActiveDetailTab("chat")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveDetailTab("chat");
              }}
              title="Натисніть, щоб відкрити переписку з менеджером"
            >
              <div className={css.lastChatPreviewHeader}>
                <span className={css.lastChatPreviewTitle}>
                  <Send size={12} /> Останнє у переписці ({singleChatSummary.last_message_source === "telegram" ? "Telegram" : singleChatSummary.last_message_source === "system" ? "Подія" : "Web"})
                </span>
                <span className={css.lastChatPreviewMeta}>
                  {singleChatSummary.last_message_at
                    ? new Date(singleChatSummary.last_message_at).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })
                    : ""}
                  {" • Відкрити →"}
                </span>
              </div>
              <div className={css.lastChatPreviewBody}>
                <strong>{singleChatSummary.last_message_author || "Користувач"}:</strong>{" "}
                {singleChatSummary.last_message_text}
              </div>
            </div>
          )}

          {activeDetailTab === "details" ? (
          <div className={css.addressInfo}>
              <p 
                className={css.clickableRow}
                onClick={(e) => handleCopyText(delivery.client, 'Клієнта', e, 'delivery_client')}
                title="Натисніть, щоб скопіювати клієнта"
              >
                <strong>Клієнт:</strong>
                <span className={css.contactRowContent}>
                  <span>{delivery.client || "Не вказано"}</span>
                  {delivery.client && (
                    <span className={css.copyContactBtn} aria-label="Скопіювати клієнта">
                      {copiedKey === 'delivery_client' ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </span>
                  )}
                </span>
              </p>
              <p>
                <strong>{isWarehouseDelivery(delivery) ? "Склад:" : "Адреса:"}</strong>{" "}
                {isWarehouseDelivery(delivery)
                  ? (delivery.target_warehouse || (delivery.address?.replace(/^Склад:\s*/i, "") || delivery.address))
                  : delivery.address}
              </p>
              <p><strong>Менеджер:</strong> {delivery.manager}</p>
              <p><strong>Дата доставки:</strong> {delivery.delivery_date}</p>
              <p><strong>Вага:</strong> <span className={css.weight}>{delivery.total_weight?.toFixed(2)} кг</span></p>
              {uniqueOrderRefs.length > 0 && (
                <p className={css.clickableRow} style={{ cursor: uniqueOrderRefs.length === 1 ? 'pointer' : 'default' }}>
                  <strong>Доповнення:</strong>
                  <span className={css.contactRowContent} style={{ gap: '6px' }}>
                    {uniqueOrderRefs.map((ref, rIdx) => (
                      <span
                        key={rIdx}
                        className={css.supplementChip}
                        onClick={(e) => handleCopyText(ref, 'Номер доповнення', e, `deliv_order_ref_${rIdx}`)}
                        title={`Натисніть, щоб скопіювати номер доповнення ${ref}`}
                        role="button"
                        tabIndex={0}
                      >
                        <span className={css.supplementChipLabel}>№</span>
                        <span>{ref}</span>
                        <span className={css.copyContactBtn} aria-label="Скопіювати доповнення">
                          {copiedKey === `deliv_order_ref_${rIdx}` ? (
                            <Check size={12} style={{ color: 'var(--accent-green)' }} />
                          ) : (
                            <Copy size={12} />
                          )}
                        </span>
                      </span>
                    ))}
                  </span>
                </p>
              )}
              {!isWarehouseDelivery(delivery) && (
                <p 
                  className={css.clickableRow}
                  onClick={(e) => handleCopyContact(delivery.contact, delivery.phone, e, 'delivery_contact')}
                  title="Натисніть, щоб скопіювати контакт та номер телефону"
                >
                  <strong>Контакт:</strong>
                  <span className={css.contactRowContent}>
                    {delivery.contact && <span>{delivery.contact}</span>}
                    {delivery.phone && (
                      <span>
                        {delivery.contact ? " (" : ""}
                        <a 
                          href={`tel:${delivery.phone}`}
                          onClick={(e) => {
                            if (typeof window !== 'undefined' && window.innerWidth > 768) {
                              e.preventDefault();
                            }
                          }}
                        >
                          {delivery.phone}
                        </a>
                        {delivery.contact ? ")" : ""}
                      </span>
                    )}
                    {!delivery.contact && !delivery.phone && <span>Не вказано</span>}
                    {(delivery.contact || delivery.phone) && (
                      <span className={css.copyContactBtn} aria-label="Скопіювати контакт">
                        {copiedKey === 'delivery_contact' ? (
                          <Check size={13} style={{ color: 'var(--accent-green)' }} />
                        ) : (
                          <Copy size={13} />
                        )}
                      </span>
                    )}
                  </span>
                </p>
              )}
              {delivery.comment && (
                <div className={css.comment}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--warning-color)', marginBottom: '4px' }}>
                    <div className={css.flashingIcon}>
                      <AlertTriangle size={18} fill="var(--alert-color)66" />
                    </div>
                    <MessageCircle size={16} />
                    <span>Коментар:</span>
                  </div>
                  {delivery.comment}
                </div>
              )}
          </div>
          ) : (
            <div className={css.chatTabWrapper}>
              <DeliveryChatPanel
                deliveryId={delivery.id}
                mode={activeDetailTab === "history" ? "history" : "chat"}
                managerName={delivery.manager}
              />
            </div>
          )}
        </div>
        {activeDetailTab === "details" && delivery.items && delivery.items.length > 0 && (
          <div className={css.itemsSection}>
            <h4 className={css.itemsTitle}>📦 Товари у доставці:</h4>
            {renderItems(delivery.items)}
          </div>
        )}
        {deleteConfirmTarget && (
          <div className={css.confirmOverlay} onClick={() => setDeleteConfirmTarget(null)}>
            <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
              <h4>Видалення доставки</h4>
              <p>Ви впевнені, що хочете видалити доставку №{deleteConfirmTarget.id}?</p>
              <div className={css.confirmActions}>
                <button className={css.confirmCancel} onClick={() => setDeleteConfirmTarget(null)}>Скасувати</button>
                <button className={css.deleteBtn} onClick={() => handleDeleteDelivery(deleteConfirmTarget)}>Видалити</button>
              </div>
            </div>
          </div>
        )}
        {changeDateTarget && (
          <div className={css.confirmOverlay} onClick={() => setChangeDateTarget(null)}>
            <div className={css.confirmModal} onClick={e => e.stopPropagation()}>
              <h4>Зміна дати доставки №{changeDateTarget.id}</h4>
              <p style={{ marginBottom: '10px' }}>Виберіть нову дату для доставки:</p>
              <input 
                type="date" 
                value={newDate} 
                onChange={(e) => setNewDate(e.target.value)} 
                style={{ padding: '8px', marginBottom: '15px', width: '100%', border: '1px solid #ccc', borderRadius: '4px' }}
              />
              <div className={css.confirmActions}>
                <button className={css.confirmCancel} onClick={() => setChangeDateTarget(null)}>Скасувати</button>
                <button className={`${css.deliveryEditBtn} ${css.btnBlue}`} onClick={() => handleChangeDeliveryDate(changeDateTarget, newDate)}>Зберегти</button>
              </div>
            </div>
          </div>
        )}
        <TTNInputModal 
          isOpen={!!ttnModalData} 
          onClose={() => setTtnModalData(null)} 
          onSubmit={(ttn) => {
            if (ttnModalData) {
              const currentDeliv = { ...ttnModalData.delivery, ttn };
              handleUpdateStatus(ttnModalData.delivery, ttnModalData.newStatus, ttn);
              setTtnModalData(null);
              setSendAccountantPromptData({ delivery: currentDeliv, ttn, isCO: false });
            }
          }} 
        />
        <BatchTTNModal
          isOpen={!!batchTtnModalData}
          npDeliveries={batchTtnModalData?.npDeliveries || []}
          onClose={() => setBatchTtnModalData(null)}
          onSubmit={(ttnData) => {
            if (batchTtnModalData) {
              const prev = batchTtnModalData;
              setBatchTtnModalData(null);
              handleBatchUpdate(prev.status, prev.date, ttnData);
            }
          }}
        />
        <SendAccountantConfirmModal
          isOpen={!!sendAccountantPromptData}
          isCO={sendAccountantPromptData?.isCO}
          ttn={sendAccountantPromptData?.ttn}
          clientName={sendAccountantPromptData?.client || sendAccountantPromptData?.delivery?.client}
          deliveriesCount={sendAccountantPromptData?.deliveries?.length || (sendAccountantPromptData?.delivery ? 1 : 0)}
          onConfirm={() => {
            if (sendAccountantPromptData) {
              const list = sendAccountantPromptData.deliveries || (sendAccountantPromptData.delivery ? [sendAccountantPromptData.delivery] : []);
              setSelectedDeliveries(list.map(d => ({ ...d, status: "Виконано" })));
              setIsEditDeliveryModalOpen(true);
              setSendAccountantPromptData(null);
            }
          }}
          onCancel={() => setSendAccountantPromptData(null)}
        />
        <NovaPoshtaDeliveryModal
          isOpen={!!npModalDelivery}
          onClose={() => setNpModalDelivery(null)}
          delivery={npModalDelivery}
        />
        <ConvertToDeliveryModal
          isOpen={!!convertModalDelivery}
          onClose={() => setConvertModalDelivery(null)}
          delivery={convertModalDelivery}
        />
      </div>
    );
  }

  if (areApplicationsVisible) {
    if (selectedClient && selectedClient.orders) {} else if (selectedClient && !selectedClient.orders && areClientsVisible) {} else {
      return (
        <div className={css.container}>
          <p className={css.emptyMessage}>Оберіть клієнта на карті для перегляду заявок</p>
        </div>
      );
    }
    if (selectedClient && selectedClient.orders) {
      const groupedOrders = {};
      selectedClient.orders.forEach(order => {
        const contractNum = order.contract_supplement || 'Без номера';
        if (!groupedOrders[contractNum]) {
          groupedOrders[contractNum] = [];
        }
        groupedOrders[contractNum].push(order);
      });
      const getProductName = (item) => {
        const parts = [item.nomenclature];
        if (item.party_sign && item.party_sign.trim() !== "") {
          parts.push(item.party_sign.trim());
        }
        if (item.buying_season && item.buying_season.trim() !== "") {
          parts.push(item.buying_season.trim());
        }
        return parts.join(" ").trim();
      };
      const getOrderDeliveryStatus = (order) => {
        if (!deliveries || deliveries.length === 0) return null;
        const currentName = getProductName(order);
        const sClient = (selectedClient.client || "").trim().toLowerCase();
        
        // Находим все активные доставки, содержащие этот заказ
        const matchingDeliveries = deliveries.filter(d => {
          const dClient = (d.client || "").trim().toLowerCase();
          const activeStatuses = ["Створено", "В роботі", "created", "inprogress", "Доставка з ЦО на клієнта", "Доставка на склад"];
          
          return dClient === sClient && 
                 activeStatuses.some(s => s.toLowerCase() === d.status?.toLowerCase()) && 
                 d.items?.some(di => 
                    di.order_ref?.trim() === order.contract_supplement?.trim() && 
                    di.product?.trim() === currentName
                 );
        });

        if (matchingDeliveries.length === 0) return null;


        if (matchingDeliveries.length === 1) return matchingDeliveries[0];

        // Якщо є доставка з ЦО - віддаємо їй перевагу
        const coDelivery = matchingDeliveries.find(d => d.status?.toLowerCase().includes("цо"));
        if (coDelivery) return coDelivery;

        // Віддаємо найактуальнішу доставку (за спаданням ID), щоб старі завершені/відправлені не перекривали статус нової
        const sorted = [...matchingDeliveries].sort((a, b) => (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0));
        return sorted[0];
      };
      return (
        <div className={css.container}>
          <div className={css.infoCard}>
            <h2 
              className={css.title}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
              onClick={(e) => handleCopyText(selectedClient.client, 'Клієнта', e, 'app_client')}
              title="Натисніть, щоб скопіювати клієнта"
            >
              <span>{selectedClient.client}</span>
              <span className={css.copyContactBtn} aria-label="Скопіювати клієнта">
                {copiedKey === 'app_client' ? (
                  <Check size={14} style={{ color: 'var(--accent-green)' }} />
                ) : (
                  <Copy size={14} />
                )}
              </span>
            </h2>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '400', opacity: 0.8 }}>
              {selectedClient.address?.manager || selectedClient.orders?.[0]?.manager || ''}
            </h3>
            <p className={css.subtitle}>
              {selectedClient.address ? (
                `${selectedClient.address.region || ''} обл., ${selectedClient.address.area || ''} район, ${selectedClient.address.commune || ''} громада, ${selectedClient.address.city || ''}`
              ) : (
                <span style={{ fontStyle: 'italic', color: '#ffa726', display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  Адреса не вказана в довіднику
                  {onEditClient && (
                    <button
                      onClick={() => onEditClient({ client: selectedClient.client, manager: selectedClient.orders?.[0]?.manager || "" })}
                      style={{
                        padding: '3px 10px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '8px',
                        border: 'none',
                        background: 'linear-gradient(135deg, var(--action-color), var(--info-color))',
                        color: '#fff',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(37,99,235,0.4)'
                      }}
                    >
                      📍 Додати адресу
                    </button>
                  )}
                </span>
              )}
            </p>
            <p className={css.orderCount}>Всього заявок: {selectedClient.count}</p>
            <p className={css.totalWeight}>Загальна вага: {selectedClient.totalWeight?.toFixed(2) || 0} кг</p>
          </div>
          <div className={css.ordersContainer}>
            {Object.entries(groupedOrders).map(([contractNum, orders]) => (
              <div key={contractNum} className={css.contractGroup}>
                <h3 
                  className={css.contractNumber}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: contractNum !== 'Без номера' ? 'pointer' : 'default' }}
                  onClick={(e) => {
                    if (contractNum !== 'Без номера') {
                      handleCopyText(contractNum, 'Номер доповнення', e, `app_contract_${contractNum}`);
                    }
                  }}
                  title={contractNum !== 'Без номера' ? "Натисніть, щоб скопіювати номер доповнення" : undefined}
                >
                  <span>Договір: {contractNum}</span>
                  {contractNum !== 'Без номера' && (
                    <span className={css.copyContactBtn} aria-label="Скопіювати доповнення">
                      {copiedKey === `app_contract_${contractNum}` ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </span>
                  )}
                </h3>
                <ul className={css.ordersList}>
                  {orders.map((order, index) => (
                    <li key={index} className={`${css.orderItem} ${getOrderDeliveryStatus(order) ? css.inDeliveryRow : ""}`}>
                      <div className={css.productName}>
                        <span className={css.nomenclatureText}>{order.nomenclature}</span>
                        <div 
                          className={css.commentBadgeWrapper}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCommentModalData({ 
                              orderRef: order.contract_supplement,
                              productName: order.nomenclature
                            });
                          }}
                        >
                          <OrderCommentBadge
                              orderRef={order.contract_supplement}
                              productName={order.nomenclature}
                              onClick={() => {}}
                          />
                        </div>
                        {(() => {
                          const delivery = getOrderDeliveryStatus(order);
                          if (!delivery) return null;
                          
                          const isCO = delivery.status?.toLowerCase().includes("цо");
                          const isAccountantSent = delivery.is_accountant_sent === true;
                          return (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span className={`${css.deliveryBadge} ${isCO ? css.badgeCO : ""}`}>
                                {isCO ? "ДОСТАВКА З ЦО" : `В ДОСТАВЦІ ${delivery.delivery_date ? `(${delivery.delivery_date})` : ""}`}
                              </span>
                              {isAccountantSent && (
                                <span 
                                  className={css.accountantBadge}
                                  style={{ fontSize: '10px', padding: '2px 8px' }}
                                  title={`Дані для виписки передано бухгалтеру (${delivery.accountant_name || 'Бухгалтерія'})${delivery.accountant_sent_at ? ` о ${new Date(delivery.accountant_sent_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                                >
                                  📑 Бухгалтеру надіслано
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div className={css.orderDetails}>
                        <span>Кількість: {formatQuantity(order.different)} | Вага: {order.total_weight?.toFixed(2) || 0} кг</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      );
    }
  }

  if (areClientsVisible) {
    if (!selectedClient) {
      return (
        <div className={css.container}>
          <p className={css.emptyMessage}>Оберіть контрагента на карті для перегляду інформації</p>
        </div>
      );
    }
    const maxWeight = selectedClient.default_car_max_weight && selectedClient.default_car_max_weight > 0 ? selectedClient.default_car_max_weight : null;
    const ownWeight = selectedClient.default_car_own_weight && selectedClient.default_car_own_weight > 0 ? selectedClient.default_car_own_weight : null;
    const payload = maxWeight && ownWeight && maxWeight > ownWeight ? maxWeight - ownWeight : null;
    const length = selectedClient.default_car_length && selectedClient.default_car_length > 0 ? selectedClient.default_car_length : null;
    const width = selectedClient.default_car_width && selectedClient.default_car_width > 0 ? selectedClient.default_car_width : null;
    const height = selectedClient.default_car_height && selectedClient.default_car_height > 0 ? selectedClient.default_car_height : null;
    const dimensionsStr = (length || width || height)
      ? `${length || '?' } x ${width || '?' } x ${height || '?' } м`
      : null;

    return (
      <div className={css.container}>
        <div className={css.infoCard}>
          <h2 
            className={css.title}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
            onClick={(e) => handleCopyText(selectedClient.client, 'Клієнта', e, 'clients_view_client')}
            title="Натисніть, щоб скопіювати клієнта"
          >
            <span>{selectedClient.client}</span>
            <span className={css.copyContactBtn} aria-label="Скопіювати клієнта">
              {copiedKey === 'clients_view_client' ? (
                <Check size={14} style={{ color: 'var(--accent-green)' }} />
              ) : (
                <Copy size={14} />
              )}
            </span>
          </h2>
          <div className={css.addressInfo}>
              <p><strong>Адреса:</strong> {selectedClient.region} обл., {selectedClient.area} район, {selectedClient.commune} громада, {selectedClient.city}</p>
              <p><strong>Менеджер:</strong> {selectedClient.manager}</p>
              <p 
                className={css.clickableRow}
                onClick={(e) => handleCopyContact(selectedClient.representative, selectedClient.phone1, e, 'client_rep')}
                title="Натисніть, щоб скопіювати контакт та номер телефону"
              >
                <strong>Контактна особа:</strong>
                <span className={css.contactRowContent}>
                  <span>{selectedClient.representative || "Не вказано"}</span>
                  {selectedClient.representative && (
                    <span className={css.copyContactBtn} aria-label="Скопіювати контакт">
                      {copiedKey === 'client_rep' ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </span>
                  )}
                </span>
              </p>
              <p 
                className={css.clickableRow}
                onClick={(e) => handleCopyContact(selectedClient.representative, selectedClient.phone1, e, 'client_phone1')}
                title="Натисніть, щоб скопіювати контакт та номер телефону"
              >
                <strong>Телефон:</strong>
                <span className={css.contactRowContent}>
                  <a 
                    href={`tel:${selectedClient.phone1}`}
                    onClick={(e) => {
                      if (typeof window !== 'undefined' && window.innerWidth > 768) {
                        e.preventDefault();
                      }
                    }}
                  >
                    {selectedClient.phone1}
                  </a>
                  <span className={css.copyContactBtn} aria-label="Скопіювати контакт">
                    {copiedKey === 'client_phone1' ? (
                      <Check size={13} style={{ color: 'var(--accent-green)' }} />
                    ) : (
                      <Copy size={13} />
                    )}
                  </span>
                </span>
              </p>
              {selectedClient.phone2 && selectedClient.phone2 !== "Не вказано" && (
                <p 
                  className={css.clickableRow}
                  onClick={(e) => handleCopyContact(selectedClient.representative, selectedClient.phone2, e, 'client_phone2')}
                  title="Натисніть, щоб скопіювати контакт та номер телефону"
                >
                  <strong>Телефон 2:</strong>
                  <span className={css.contactRowContent}>
                    <a 
                      href={`tel:${selectedClient.phone2}`}
                      onClick={(e) => {
                        if (typeof window !== 'undefined' && window.innerWidth > 768) {
                          e.preventDefault();
                        }
                      }}
                    >
                      {selectedClient.phone2}
                    </a>
                    <span className={css.copyContactBtn} aria-label="Скопіювати контакт">
                      {copiedKey === 'client_phone2' ? (
                        <Check size={13} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </span>
                  </span>
                </p>
              )}
              {selectedClient.email && <p><strong>Email:</strong> {selectedClient.email}</p>}
          </div>
          {(selectedClient.default_car_make || selectedClient.default_car_number || selectedClient.default_driver || maxWeight || ownWeight || dimensionsStr) && (
            <div className={css.vehicleInfoSection}>
              <div className={css.vehicleInfoTitle}>🚗 Авто за замовчуванням</div>
              <div className={css.vehicleInfoGrid}>
                {selectedClient.default_car_make && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Марка</span>
                    <span className={css.vehicleInfoValue}>{selectedClient.default_car_make}</span>
                  </div>
                )}
                {selectedClient.default_car_number && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Номер</span>
                    <span className={css.vehicleInfoValue}>{selectedClient.default_car_number}</span>
                  </div>
                )}
                {selectedClient.default_trailer_number && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Причіп</span>
                    <span className={css.vehicleInfoValue}>{selectedClient.default_trailer_number}</span>
                  </div>
                )}
                {selectedClient.default_driver && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Водій</span>
                    <span className={css.vehicleInfoValue}>{selectedClient.default_driver}</span>
                  </div>
                )}
                {maxWeight && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Повна маса</span>
                    <span className={css.vehicleInfoValue}>{maxWeight.toLocaleString()} кг</span>
                  </div>
                )}
                {payload && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Вантажопідйомність</span>
                    <span className={css.vehicleInfoValue} style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>{(payload / 1000).toFixed(1)} т</span>
                  </div>
                )}
                {dimensionsStr && (
                  <div className={css.vehicleInfoItem} style={{ gridColumn: '1 / -1' }}>
                    <span className={css.vehicleInfoLabel}>Габарити (Д х Ш х В)</span>
                    <span className={css.vehicleInfoValue}>{dimensionsStr}</span>
                  </div>
                )}
              </div>
            </div>
          )}
          {selectedClient.default_np_data?.city && (
            <div className={css.vehicleInfoSection} style={{ marginTop: '10px' }}>
              <div className={css.vehicleInfoTitle}>📦 Нова Пошта за замовчуванням</div>
              <div className={css.vehicleInfoGrid}>
                <div className={css.vehicleInfoItem}>
                  <span className={css.vehicleInfoLabel}>Місто</span>
                  <span className={css.vehicleInfoValue}>{selectedClient.default_np_data.city?.main_description || ""}</span>
                </div>
                <div className={css.vehicleInfoItem} style={{ gridColumn: '1 / -1' }}>
                  <span className={css.vehicleInfoLabel}>{selectedClient.default_np_data.deliveryType === "address" ? "Адреса" : "Відділення/Поштомат"}</span>
                  <span className={css.vehicleInfoValue}>{selectedClient.default_np_data.deliveryType === "address" ? selectedClient.default_np_data.address : selectedClient.default_np_data.warehouse?.description || "Не обрано"}</span>
                </div>
                <div className={css.vehicleInfoItem}>
                  <span className={css.vehicleInfoLabel}>Отримувач</span>
                  <span className={css.vehicleInfoValue}>
                    {selectedClient.default_np_data.recipientType === "company"
                      ? `${selectedClient.default_np_data.companyName || "Не вказано"} (${selectedClient.default_np_data.companyEdrpou || ""})`
                      : selectedClient.default_np_data.recipientName || "Фізособа"}
                  </span>
                </div>
                {selectedClient.default_np_data.recipientPhone && (
                  <div className={css.vehicleInfoItem}>
                    <span className={css.vehicleInfoLabel}>Тел. отримувача</span>
                    <span className={css.vehicleInfoValue}>
                      <a href={`tel:${selectedClient.default_np_data.recipientPhone}`} style={{ color: 'inherit' }}>
                        {selectedClient.default_np_data.recipientPhone}
                      </a>
                    </span>
                  </div>
                )}
                <div className={css.vehicleInfoItem}>
                  <span className={css.vehicleInfoLabel}>Оплата</span>
                  <span className={css.vehicleInfoValue}>{selectedClient.default_np_data.payer === "sender" ? "Відправник" : "Отримувач"} ({selectedClient.default_np_data.paymentMethod === "cash" ? "Готівка" : "Безготівка"})</span>
                </div>
              </div>
            </div>
          )}
        </div>
        {!isGuest && (
          <button className={css.editButton} onClick={() => setEditClientRequest(selectedClient)}>Редагувати</button>
        )}
      </div>
    );
  }

  if (!addressData || Object.keys(addressData).length === 0) {
    return (
      <div className={css.container}>
        <p className={css.emptyMessage}>Оберіть адресу на карті або через пошук</p>
      </div>
    );
  }

  return (
    <div className={css.container}>
      <div className={css.infoCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <h2 className={css.title} style={{ margin: 0 }}>Обрана адреса</h2>
          <button
            type="button"
            onClick={() => clearAddressData()}
            style={{
              padding: '4px 10px',
              fontSize: '12px',
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
          >
            Очистити
          </button>
        </div>
        <div className={css.addressInfo}>
          <p><strong>Адреса:</strong> {addressData.display_name}</p>
          {addressData.lat && <p><strong>Координати:</strong> {addressData.lat}, {addressData.lon}</p>}
        </div>
      </div>
      {commentModalData && (
        <OrderCommentModal
          orderRef={commentModalData.orderRef}
          commentType="product"
          productName={commentModalData.productName}
          onClose={() => setCommentModalData(null)}
          readOnly={true}
        />
      )}
      <TTNInputModal 
        isOpen={!!ttnModalData} 
        onClose={() => setTtnModalData(null)} 
        onSubmit={(ttn) => {
          if (ttnModalData) {
            const currentDeliv = { ...ttnModalData.delivery, ttn };
            handleUpdateStatus(ttnModalData.delivery, ttnModalData.newStatus, ttn);
            setTtnModalData(null);
            setSendAccountantPromptData({ delivery: currentDeliv, ttn, isCO: false });
          }
        }} 
      />
      <BatchTTNModal
        isOpen={!!batchTtnModalData}
        npDeliveries={batchTtnModalData?.npDeliveries || []}
        onClose={() => setBatchTtnModalData(null)}
        onSubmit={(ttnData) => {
          if (batchTtnModalData) {
            const prev = batchTtnModalData;
            setBatchTtnModalData(null);
            handleBatchUpdate(prev.status, prev.date, ttnData);
          }
        }}
      />
      <SendAccountantConfirmModal
        isOpen={!!sendAccountantPromptData}
        isCO={sendAccountantPromptData?.isCO}
        ttn={sendAccountantPromptData?.ttn}
        clientName={sendAccountantPromptData?.client || sendAccountantPromptData?.delivery?.client}
        deliveriesCount={sendAccountantPromptData?.deliveries?.length || (sendAccountantPromptData?.delivery ? 1 : 0)}
        onConfirm={() => {
          if (sendAccountantPromptData) {
            const list = sendAccountantPromptData.deliveries || (sendAccountantPromptData.delivery ? [sendAccountantPromptData.delivery] : []);
            setSelectedDeliveries(list.map(d => ({ ...d, status: "Виконано" })));
            setIsEditDeliveryModalOpen(true);
            setSendAccountantPromptData(null);
          }
        }}
        onCancel={() => setSendAccountantPromptData(null)}
      />
    </div>
  );
}
