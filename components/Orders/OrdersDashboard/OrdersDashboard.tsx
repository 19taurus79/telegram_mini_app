"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Responsive, WidthProvider, Layout, Layouts } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import styles from "./OrdersDashboard.module.css";
import ClientsWidget from "./components/ClientsWidget";
import ContractsWidget from "./components/ContractsWidget";
import DetailsWidget from "./components/DetailsWidget";
import { useQuery } from "@tanstack/react-query";
import { getContracts, getClients, getAllContracts } from "@/lib/api";
import { Client, Contract } from "@/types/types";
import { Layers, RotateCcw, Users } from "lucide-react";
import ChatFABButton from "@/components/Orders/ChatFABButton/ChatFABButton";
import DraggableChatModal from "@/components/DraggableChatModal/DraggableChatModal";
import { useInitData } from "@/lib/useInitData";

const ResponsiveGridLayout = WidthProvider(Responsive);

const STORAGE_KEY = "orders-dashboard-layouts";
const STORAGE_STATE_KEY = "orders-dashboard-state";

const defaultLayouts: Layouts = {
  lg: [
    { i: "clients", x: 0, y: 0, w: 3, h: 12, minW: 2, minH: 6 },
    { i: "contracts", x: 3, y: 0, w: 3, h: 12, minW: 2, minH: 6 },
    { i: "details", x: 6, y: 0, w: 6, h: 12, minW: 4, minH: 6 },
  ],
  md: [
    { i: "clients", x: 0, y: 0, w: 3, h: 12, minW: 2, minH: 6 },
    { i: "contracts", x: 3, y: 0, w: 3, h: 12, minW: 2, minH: 6 },
    { i: "details", x: 6, y: 4, w: 4, h: 12, minW: 4, minH: 6 },
  ],
  sm: [
    { i: "clients", x: 0, y: 0, w: 6, h: 6, minW: 6, minH: 4 },
    { i: "contracts", x: 0, y: 6, w: 6, h: 6, minW: 6, minH: 4 },
    { i: "details", x: 0, y: 12, w: 6, h: 8, minW: 6, minH: 4 },
  ],
};

interface OrdersDashboardProps {
  initData: string;
}

export default function OrdersDashboard({ initData }: OrdersDashboardProps) {
  const [layouts, setLayouts] = useState<Layouts>(defaultLayouts);
  const [selectedClients, setSelectedClients] = useState<Client[]>([]);
  const [showAllClients, setShowAllClients] = useState(false);
  const [selectedContracts, setSelectedContracts] = useState<Contract[]>([]);
  const [showAllContracts, setShowAllContracts] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("");
  const [selectedManager, setSelectedManager] = useState<string>("");
  const appliedUrlClientRef = useRef(false);
  const appliedUrlContractRef = useRef(false);
  
  const effectiveInitData = useInitData() || initData;

  // Запит на отримання списку всіх клієнтів
  const { data: allClients } = useQuery({
    queryKey: ["clients", "all_clients_dashboard", effectiveInitData],
    queryFn: () => getClients({ searchValue: null, initData: effectiveInitData || "" }),
    enabled: true,
  });

  // Запит на отримання всіх доповнень (для глобальних фільтрів складав/менеджерів на старті)
  const { data: allContracts } = useQuery({
    queryKey: ["all_contracts_dashboard", effectiveInitData],
    queryFn: () => getAllContracts(effectiveInitData || ""),
    enabled: true,
  });

  const chatOrderRef = useMemo(() => {
    return selectedContracts.length > 0 ? selectedContracts[0].contract_supplement : null;
  }, [selectedContracts]);

  // Запит на отримання контрактів обраних клієнтів
  const clientIds = useMemo(() => selectedClients.map(c => c.id).sort().join(','), [selectedClients]);
  const { data: contracts } = useQuery({
    queryKey: ["contracts", clientIds, effectiveInitData],
    queryFn: async () => {
      if (selectedClients.length === 0) return [];
      const results = await Promise.all(
        selectedClients.map(client =>
          getContracts({ client: client.id, initData: effectiveInitData })
        )
      );
      return results.flat();
    },
    enabled: selectedClients.length > 0 && !!effectiveInitData,
  });

  // Список доступних контрактів для відображення
  const effectiveContracts = useMemo(() => {
    if (selectedClients.length > 0) return contracts || [];
    return [];
  }, [selectedClients, contracts]);

  const availableWarehouses = useMemo(() => {
    const source = (allContracts && allContracts.length > 0) ? allContracts : (contracts || []);
    const set = new Set<string>();
    source.forEach((c) => {
      if (c.shipping_warehouse && c.shipping_warehouse.trim()) {
        set.add(c.shipping_warehouse.trim());
      }
    });
    return Array.from(set).sort();
  }, [allContracts, contracts]);

  const availableManagers = useMemo(() => {
    const source = (allContracts && allContracts.length > 0) ? allContracts : (contracts || []);
    const set = new Set<string>();
    source.forEach((c) => {
      if (c.manager && c.manager.trim()) {
        set.add(c.manager.trim());
      }
    });
    return Array.from(set).sort();
  }, [allContracts, contracts]);

  // Фільтрація списку клієнтів за обраним складом та/або менеджером
  const filteredClients = useMemo(() => {
    if (!allClients) return [];
    if (!selectedWarehouse && !selectedManager) return allClients;

    const matchingClientNames = new Set<string>();
    (allContracts || []).forEach((c) => {
      if (selectedWarehouse && c.shipping_warehouse?.trim() !== selectedWarehouse) return;
      if (selectedManager && c.manager?.trim() !== selectedManager) return;
      if (c.client && c.client.trim()) {
        matchingClientNames.add(c.client.trim().toLowerCase());
      }
    });

    return allClients.filter((c) =>
      c.client ? matchingClientNames.has(c.client.trim().toLowerCase()) : false
    );
  }, [allClients, allContracts, selectedWarehouse, selectedManager]);

  // Завантаження збереженого макету та стану з localStorage
  useEffect(() => {
    setIsClient(true);
    const savedLayouts = localStorage.getItem(STORAGE_KEY);
    if (savedLayouts) {
      try {
        const parsed = JSON.parse(savedLayouts);
        setLayouts(parsed);
      } catch (e) {
        console.error("Failed to parse saved layouts:", e);
      }
    }

    const params = new URLSearchParams(window.location.search);
    const hasUrlSelection = Boolean(params.get("client") || params.get("contract"));

    const savedState = localStorage.getItem(STORAGE_STATE_KEY);
    if (savedState && !hasUrlSelection) {
        try {
            const parsedState = JSON.parse(savedState);
            if (parsedState.selectedClients) setSelectedClients(parsedState.selectedClients);
            // Backward compat: migrate old single-client format
            else if (parsedState.selectedClient) setSelectedClients([parsedState.selectedClient]);
            if (parsedState.selectedContracts) setSelectedContracts(parsedState.selectedContracts);
            if (parsedState.showAllContracts) setShowAllContracts(parsedState.showAllContracts);
        } catch (e) {
             console.error("Failed to parse saved state:", e);
        }
    }
  }, []);

  // Pre-select client & contract when navigated from Analytics (/orders?client=...&contract=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlClient = params.get("client")?.trim().toLowerCase();
    const urlContract = params.get("contract")?.trim().toLowerCase();

    if (urlClient && !appliedUrlClientRef.current && allClients && allClients.length > 0) {
      const matchedClient = allClients.find(
        (c) => c.client?.trim().toLowerCase() === urlClient
      );
      if (matchedClient) {
        setSelectedWarehouse("");
        setSelectedManager("");
        setShowAllClients(false);
        setSelectedClients([matchedClient]);
      }
      appliedUrlClientRef.current = true;
    }

    const contractPool = (contracts && contracts.length > 0) ? contracts : (allContracts || []);
    if (urlContract && !appliedUrlContractRef.current && contractPool.length > 0) {
      const matchedContract = contractPool.find(
        (c) => c.contract_supplement?.trim().toLowerCase() === urlContract
      );
      if (matchedContract) {
        setShowAllContracts(false);
        setSelectedContracts([matchedContract]);
        appliedUrlContractRef.current = true;
      }
    }
  }, [allClients, allContracts, contracts]);

  // Збереження стану при зміні
  useEffect(() => {
    if (isClient) { // Зберігаємо тільки якщо ми вже на клієнті (після гідратації)
        const stateToSave = {
            selectedClients,
            selectedContracts,
            showAllContracts
        };
        localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(stateToSave));
    }
  }, [selectedClients, selectedContracts, showAllContracts, isClient]);

  // Збереження макету при його зміні
  const handleLayoutChange = useCallback(
    (currentLayout: Layout[], allLayouts: Layouts) => {
      setLayouts(allLayouts);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allLayouts));
    },
    []
  );

  const handleResetLayout = () => {
    localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  };

  const handleSelectClient = (client: Client, isMulti: boolean) => {
    if (isMulti) {
      // Ctrl+click: toggle client in selection
      setSelectedClients(prev => {
        const exists = prev.some(c => c.id === client.id);
        if (exists) {
          return prev.filter(c => c.id !== client.id);
        } else {
          return [...prev, client];
        }
      });
    } else {
      // Normal click: select only this client
      setSelectedClients([client]);
    }
    setSelectedContracts([]);
    setShowAllContracts(false);
  };

  const handleSelectContract = (contract: Contract) => {
      setSelectedContracts((prev) => {
          const isSelected = prev.some(c => c.contract_supplement === contract.contract_supplement);
          if (isSelected) {
              return prev.filter(c => c.contract_supplement !== contract.contract_supplement);
          } else {
              return [...prev, contract];
          }
      });
    setShowAllContracts(false); // Вимикаємо прапорець "Всі", бо це ручний вибір. Хоча логіка може бути іншою.
  };

  const toggleShowAllClients = () => {
    setShowAllClients((prev) => !prev);
    if (!showAllClients) {
      if (filteredClients) {
        setSelectedClients(filteredClients);
      }
    } else {
      setSelectedClients([]);
    }
    setSelectedContracts([]);
    setShowAllContracts(false);
  };

  const toggleShowAll = () => {
    setShowAllContracts((prev) => !prev);
    if (!showAllContracts) {
      // Якщо вмикаємо "Всі", то виділяємо всі доступні контракти
      if (contracts) {
          setSelectedContracts(contracts);
      }
    } else {
        // Якщо вимикаємо "Всі", скидаємо виділення? Або залишаємо як є?
        // Зазвичай "Select All" -> "Deselect All".
        setSelectedContracts([]);
    }
  };

  if (!isClient) return null;

  // Simple mobile check (render stack if screen width < 768 or based on breakpoint)
  // For now using grid layout's responsive capabilities, but if purely mobile device, maybe stack.
  // We'll stick to ResponsiveGridLayout which handles SM breakpoint.

  return (
    <div className={styles.dashboardContainer}>
      <div className={styles.topToolbar}>
        <div className={styles.filterGroup}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className={styles.filterLabel}>🏢 Склад:</span>
            <select
              value={selectedWarehouse}
              onChange={(e) => setSelectedWarehouse(e.target.value)}
              className={styles.luxurySelect}
            >
              <option value="">
                {availableWarehouses.length > 0
                  ? `Усі склади (${availableWarehouses.length})`
                  : "Усі склади"}
              </option>
              {availableWarehouses.map((wh) => (
                <option key={wh} value={wh}>
                  🏬 {wh}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className={styles.filterLabel}>👤 Менеджер:</span>
            <select
              value={selectedManager}
              onChange={(e) => setSelectedManager(e.target.value)}
              className={styles.luxurySelect}
            >
              <option value="">
                {availableManagers.length > 0
                  ? `Усі менеджери (${availableManagers.length})`
                  : "Усі менеджери"}
              </option>
              {availableManagers.map((mgr) => (
                <option key={mgr} value={mgr}>
                  👤 {mgr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={handleResetLayout}
          className={styles.toggleButton}
          title="Скинути макет"
        >
          <RotateCcw size={14} /> Скинути макет
        </button>
      </div>
      
      <ResponsiveGridLayout
        className={styles.gridLayout}
        layouts={layouts}
        breakpoints={{ lg: 1200, md: 996, sm: 768 }}
        cols={{ lg: 12, md: 10, sm: 6 }}
        rowHeight={30}
        onLayoutChange={handleLayoutChange}
        draggableHandle={`.${styles.dragHandle}`}
        isResizable={true}
        isDraggable={true}
        margin={[16, 16]}
      >
        <div key="clients">
          <div className={styles.gridItem}>
            <div className={styles.gridItemHeader}>
              <div className={styles.headerLeft}>
                <span className={styles.dragHandle}>⋮⋮</span>
                <span className={styles.gridItemTitle}>Клієнти</span>
              </div>
              <div>
                <button
                  className={`${styles.toggleButton} ${
                    showAllClients ? styles.toggleButtonActive : ""
                  }`}
                  onClick={toggleShowAllClients}
                  title="Вибрати всіх клієнтів"
                >
                  <Users size={14} /> Всі
                </button>
              </div>
            </div>
            <div className={styles.gridItemContent}>
              <ClientsWidget
                initData={initData}
                selectedClients={selectedClients}
                clientsList={filteredClients}
                onSelectClient={handleSelectClient}
              />
            </div>
          </div>
        </div>

        <div key="contracts">
          <div className={styles.gridItem}>
            <div className={styles.gridItemHeader}>
              <div className={styles.headerLeft}>
                <span className={styles.dragHandle}>⋮⋮</span>
                <span className={styles.gridItemTitle}>Доповнення</span>
              </div>
              <div>
                <button
                  className={`${styles.toggleButton} ${
                    showAllContracts ? styles.toggleButtonActive : ""
                  }`}
                  onClick={toggleShowAll}
                  title="Показати товари по всім доповненням"
                >
                  <Layers size={14} /> Всі
                </button>
              </div>
            </div>
            <div className={styles.gridItemContent}>
              <ContractsWidget
                initData={initData}
                selectedClients={selectedClients}
                contracts={effectiveContracts}
                selectedContracts={selectedContracts}
                onSelectContract={handleSelectContract}
                selectedWarehouse={selectedWarehouse}
                selectedManager={selectedManager}
              />
            </div>
          </div>
        </div>

        <div key="details">
          <div className={styles.gridItem}>
            <div className={styles.gridItemHeader}>
              <div className={styles.headerLeft}>
                <span className={styles.dragHandle}>⋮⋮</span>
                <span className={styles.gridItemTitle}>
                  Деталі замовлення 
                  {selectedContracts.length > 0 && !showAllContracts ? ` (${selectedContracts.length})` : ""}
                  {showAllContracts ? " (Всі доповнення)" : ""}
                  {selectedClients.length > 1 ? ` — ${selectedClients.length} клієнтів` : ""}
                </span>
              </div>
            </div>
            <div className={styles.gridItemContent}>
              <DetailsWidget
                initData={initData}
                selectedClients={selectedClients}
                selectedContracts={selectedContracts}
                showAllContracts={showAllContracts}
                selectedWarehouse={selectedWarehouse}
                selectedManager={selectedManager}
              />
            </div>
          </div>
        </div>
      </ResponsiveGridLayout>

      {chatOrderRef && !isChatOpen && (
        <ChatFABButton
          orderRef={chatOrderRef}
          onClick={() => setIsChatOpen(true)}
          initData={effectiveInitData}
        />
      )}

      {chatOrderRef && isChatOpen && (
        <DraggableChatModal
          orderRef={chatOrderRef}
          onClose={() => setIsChatOpen(false)}
        />
      )}
    </div>
  );
}
