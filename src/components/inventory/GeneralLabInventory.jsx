"use client";
import { useEffect, useMemo, useState } from "react";
import CloudinaryUploader from "@/components/CloudinaryUploader";
import inventoryService from "@/lib/inventory";
import { useAuth } from "@/contexts/AuthContext";
import { isDemoMode } from "@/lib/demoMode";
import {
  getDemoCategories,
  getDemoEquipment,
  setDemoCategories,
  setDemoEquipment,
} from "@/lib/demoStore";
import InventoryCatalogue from "./InventoryCatalogue";
import InventoryDialog from "./InventoryDialog";
import {
  isDerivedStatusFilter,
  listAllEquipment,
  matchesStatusFilter,
} from "./inventoryStatus.mjs";
import { Alert, DemoBanner, Toast } from "./InventoryUi";
import styles from "./inventory.module.css";

const DEMO = isDemoMode();

function categoryIdOf(value) {
  if (!value) return "";
  return typeof value === "object" ? value._id || value.id || "" : String(value);
}

const GeneralLabInventory = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [locationOptions, setLocationOptions] = useState([]);
  const [safetyRulesMap, setSafetyRulesMap] = useState({});
  const [requestItemModal, setRequestItemModal] = useState(null);
  const [requestForm, setRequestForm] = useState({
    quantity: 1,
    projectName: "",
    expectedReturnDate: "",
    reason: "",
    safetyAcknowledged: false,
  });
  const [requestError, setRequestError] = useState("");
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [limit, setLimit] = useState(20);
  const [skip, setSkip] = useState(0);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 20, skip: 0, hasMore: false });
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [categoryError, setCategoryError] = useState("");
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [error, setError] = useState("");
  const { user } = useAuth();
  const [refreshTick, setRefreshTick] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    description: "",
    categoryId: "",
    imageUrl: "",
    minQuantity: 0,
    currentQuantity: 0,
    maxQuantity: 0,
    modelNumber: "",
    serialNumber: "",
    manufacturer: "",
    purchaseDate: "",
    purchasePrice: "",
    location: "",
  });
  const [createError, setCreateError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    id: "",
    name: "",
    description: "",
    categoryId: "",
    imageUrl: "",
    minQuantity: 0,
    currentQuantity: 0,
    maxQuantity: 0,
    modelNumber: "",
    serialNumber: "",
    manufacturer: "",
    purchaseDate: "",
    purchasePrice: "",
    location: "",
  });
  const [editError, setEditError] = useState("");
  const [createSpecList, setCreateSpecList] = useState([]);
  const [editSpecList, setEditSpecList] = useState([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [toast, setToast] = useState({ visible: false, message: "", kind: "success" });
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", description: "", parentCategoryId: "" });
  const [catError, setCatError] = useState("");
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catEditingId, setCatEditingId] = useState("");
  const [catEditValues, setCatEditValues] = useState({ name: "", description: "", parentCategoryId: "" });
  const [viewMode, setViewMode] = useState("list");

  useEffect(() => {
    if (DEMO) {
      setCategories(getDemoCategories());
      return;
    }
    let isMounted = true;
    const loadInitial = async () => {
      const [metaResult, catsResult] = await Promise.allSettled([
        inventoryService.getLocationsAndSafetyRules(),
        inventoryService.listCategories(),
      ]);
      if (!isMounted) return;
      if (metaResult.status === "fulfilled") {
        const meta = metaResult.value;
        setLocationOptions(Array.isArray(meta?.locations) ? meta.locations : []);
        setSafetyRulesMap(meta?.safetyRules && typeof meta.safetyRules === "object" ? meta.safetyRules : {});
      }
      if (catsResult.status === "fulfilled") {
        setCategoryError("");
        setCategories(catsResult.value);
      } else {
        setCategoryError(catsResult.reason?.message || "Failed to load categories");
      }
    };
    loadInitial();
    return () => { isMounted = false; };
  }, [categoryRetry]);

  // Demo mode equipment — local + sessionStorage so detail pages stay in sync
  const [demoItems, setDemoItems] = useState(null);

  useEffect(() => {
    if (!DEMO) return;
    setDemoItems(getDemoEquipment());
  }, []);

  useEffect(() => {
    if (DEMO) {
      if (!demoItems) return;
      setIsLoading(true);
      let filtered = demoItems || [];
      if (categoryFilter) filtered = filtered.filter(it => categoryIdOf(it.categoryId) === categoryFilter);
      if (locationFilter) filtered = filtered.filter(it => it.location === locationFilter);
      if (statusFilter) {
        filtered = filtered.filter((item) => matchesStatusFilter(item, statusFilter));
      }
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        filtered = filtered.filter(it =>
          (it.name || "").toLowerCase().includes(q) ||
          (it.description || "").toLowerCase().includes(q) ||
          (it.manufacturer || "").toLowerCase().includes(q) ||
          (it.modelNumber || "").toLowerCase().includes(q)
        );
      }
      const total = filtered.length;
      const page = filtered.slice(skip, skip + limit);
      setItems(page);
      setPagination({ total, limit, skip, hasMore: skip + limit < total });
      setIsLoading(false);
      return;
    }
    let isMounted = true;
    const loadEquipment = async () => {
      try {
        setIsLoading(true);
        setError("");
        const filters = {
          categoryId: categoryFilter || undefined,
          location: locationFilter || undefined,
          q: searchTerm || undefined,
        };

        if (isDerivedStatusFilter(statusFilter)) {
          // Apply the same derived status rules used by the inventory cards.
          // Do not send values such as "low_stock" to an API field that stores
          // lifecycle statuses; they are quantity-based classifications.
          const allMatches = await listAllEquipment(inventoryService, filters);
          if (!isMounted) return;

          const filteredItems = allMatches.filter((item) =>
            matchesStatusFilter(item, statusFilter)
          );
          const total = filteredItems.length;
          const pageItems = filteredItems.slice(skip, skip + limit);

          setItems(pageItems);
          setPagination({
            total,
            limit,
            skip,
            hasMore: skip + pageItems.length < total,
          });
        } else {
          const data = await inventoryService.listEquipment({
            ...filters,
            status: statusFilter || undefined,
            limit,
            skip,
          });
          if (!isMounted) return;
          setItems(data.items || []);
          setPagination(data.pagination || { total: 0, limit, skip, hasMore: false });
        }
      } catch (e) {
        if (!isMounted) return;
        setError(e.message || "Failed to load inventory");
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    setIsLoading(true);
    if (!searchTerm) {
      loadEquipment();
      return () => { isMounted = false; };
    }
    const timer = setTimeout(loadEquipment, 250);
    return () => { isMounted = false; clearTimeout(timer); };
  }, [categoryFilter, locationFilter, statusFilter, searchTerm, limit, skip, refreshTick, demoItems]);

  const statusOptions = useMemo(() => ([
    { value: "", label: "All" },
    { value: "available", label: "Available" },
    { value: "low_stock", label: "Low stock" },
    { value: "out_of_stock", label: "Issued" },
    { value: "maintenance", label: "Under repair" },
  ]), []);

  const handleOpenRequestItem = (item) => {
    if (!user) {
      setToast({ visible: true, message: "Please sign in to request lab inventory items.", kind: "error" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 3000);
      return;
    }
    setRequestItemModal(item);
    setRequestForm({
      quantity: 1,
      projectName: "",
      expectedReturnDate: "",
      reason: "",
      safetyAcknowledged: false,
    });
    setRequestError("");
  };

  const handleSubmitRequestItem = async (e) => {
    e.preventDefault();
    if (!requestItemModal) return;
    setRequestError("");
    const qty = Number(requestForm.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > Number(requestItemModal.currentQuantity || 1)) {
      setRequestError(`Quantity must be between 1 and ${requestItemModal.currentQuantity}.`);
      return;
    }
    if (!requestForm.expectedReturnDate) {
      setRequestError("Expected return date is required.");
      return;
    }
    const itemSafetyTag = requestItemModal.safetyTag && requestItemModal.safetyTag !== "none"
      ? requestItemModal.safetyTag
      : (Array.isArray(requestItemModal.safetyTags) ? requestItemModal.safetyTags.find((t) => t && t !== "none") : null);
    if (itemSafetyTag && !requestForm.safetyAcknowledged) {
      setRequestError("Please acknowledge the safety rules before submitting.");
      return;
    }
    setRequestSubmitting(true);
    try {
      await inventoryService.requestEquipment(requestItemModal._id, {
        quantity: qty,
        projectName: requestForm.projectName.trim() || undefined,
        expectedReturnDate: requestForm.expectedReturnDate,
        reason: requestForm.reason.trim() || undefined,
        safetyAcknowledged: Boolean(requestForm.safetyAcknowledged),
      });
      setRequestItemModal(null);
      setToast({
        visible: true,
        message: "Checkout request submitted for Inventory Manager approval.",
        kind: "success",
      });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 3500);
    } catch (err) {
      setRequestError(err.message || "Failed to submit request");
    } finally {
      setRequestSubmitting(false);
    }
  };

  const role = user?.role || null;
  const isAdvancedRole = ["mentor", "researcher", "admin"].includes(role);
  const showAdvancedFields = DEMO || isAdvancedRole;
  const canEdit = false;
  const canDelete = false;
  const canManageCategories = false;

  const persistDemoItems = (updater) => {
    setDemoItems((prev) => {
      const value = typeof updater === "function" ? updater(prev || []) : updater;
      setDemoEquipment(value);
      return value;
    });
  };

  const requestDelete = (id) => {
    if (!canDelete) return;
    setConfirmDeleteId(id);
  };

  const performDelete = async () => {
    if (!confirmDeleteId) return;
    if (DEMO) {
      persistDemoItems((prev) => (prev || []).filter((it) => it._id !== confirmDeleteId));
      setConfirmDeleteId("");
      setToast({ visible: true, message: "[Demo] Equipment removed (local only)", kind: "success" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 2500);
      return;
    }
    try {
      setIsLoading(true);
      await inventoryService.deleteEquipment(confirmDeleteId);
      setConfirmDeleteId("");
      setRefreshTick((x) => x + 1);
      setToast({ visible: true, message: "Equipment deleted", kind: "success" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 2500);
    } catch (e) {
      setToast({ visible: true, message: e.message || "Delete failed", kind: "error" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "error" }), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setCreateError("");
    setCreateForm({ name: "", description: "", categoryId: "", imageUrl: "", minQuantity: 0, currentQuantity: 0, maxQuantity: 0, modelNumber: "", serialNumber: "", manufacturer: "", purchaseDate: "", purchasePrice: "", location: "" });
    setCreateSpecList([]);
    setIsCreateOpen(true);
  };

  const handleSubmitCreate = async (e) => {
    e?.preventDefault?.();
    setCreateError("");
    if (!createForm.name || createForm.name.trim().length < 2) {
      setCreateError("Name is required (min 2 chars)");
      return;
    }
    if (!createForm.categoryId) {
      setCreateError("Category is required");
      return;
    }
    if (DEMO) {
      const cat = categories.find((c) => c._id === createForm.categoryId);
      const newItem = {
        _id: `demo-${Date.now()}`,
        name: createForm.name.trim(),
        description: createForm.description?.trim() || "",
        categoryId: cat ? { _id: cat._id, name: cat.name } : createForm.categoryId,
        imageUrl: createForm.imageUrl || "",
        minQuantity: Number(createForm.minQuantity) || 0,
        currentQuantity: Number(createForm.currentQuantity) || 0,
        maxQuantity: createForm.maxQuantity !== "" ? Number(createForm.maxQuantity) : undefined,
        modelNumber: createForm.modelNumber?.trim() || "",
        manufacturer: createForm.manufacturer?.trim() || "",
        location: createForm.location?.trim() || "",
        status: "available",
      };
      persistDemoItems((prev) => [newItem, ...(prev || [])]);
      setIsCreateOpen(false);
      setToast({ visible: true, message: "[Demo] Component added (local only)", kind: "success" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 2500);
      return;
    }
    try {
      setIsSubmitting(true);
      const toSpecObject = (list) => (list || []).filter(i => (i?.key || "").trim()).reduce((acc, cur) => ({ ...acc, [cur.key]: cur.value || "" }), {});
      await inventoryService.createEquipment({
        name: createForm.name.trim(),
        description: createForm.description?.trim() || undefined,
        categoryId: createForm.categoryId,
        imageUrl: createForm.imageUrl || undefined,
        minQuantity: Number(createForm.minQuantity) || 0,
        currentQuantity: Number(createForm.currentQuantity) || 0,
        maxQuantity: createForm.maxQuantity !== "" ? Number(createForm.maxQuantity) : undefined,
        modelNumber: createForm.modelNumber?.trim() || undefined,
        serialNumber: createForm.serialNumber?.trim() || undefined,
        manufacturer: createForm.manufacturer?.trim() || undefined,
        purchaseDate: createForm.purchaseDate || undefined,
        purchasePrice: createForm.purchasePrice !== "" ? Number(createForm.purchasePrice) : undefined,
        location: createForm.location?.trim() || undefined,
        specifications: toSpecObject(createSpecList),
      });
      setIsCreateOpen(false);
      setRefreshTick((x) => x + 1);
    } catch (e) {
      setCreateError(e.message || "Create failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (item) => {
    setEditError("");
    setEditForm({
      id: item._id,
      name: item.name || "",
      description: item.description || "",
      categoryId: categoryIdOf(item.categoryId),
      imageUrl: item.imageUrl || "",
      minQuantity: Number(item.minQuantity) || 0,
      currentQuantity: Number(item.currentQuantity) || 0,
      maxQuantity: Number(item.maxQuantity) || 0,
      modelNumber: item.modelNumber || "",
      serialNumber: item.serialNumber || "",
      manufacturer: item.manufacturer || "",
      purchaseDate: item.purchaseDate ? String(item.purchaseDate).slice(0,10) : "",
      purchasePrice: item.purchasePrice ?? "",
      location: item.location || "",
    });
    const specs = item?.specifications || {};
    const specEntries = Array.isArray(specs)
      ? specs.map((row) => ({ key: row.key || "", value: String(row.value ?? "") }))
      : Object.entries(specs).map(([k, v]) => ({ key: k, value: String(v) }));
    setEditSpecList(specEntries);
    setIsEditOpen(true);
  };

  const handleSubmitEdit = async (e) => {
    e?.preventDefault?.();
    setEditError("");
    if (!editForm.name || editForm.name.trim().length < 2) {
      setEditError("Name is required (min 2 chars)");
      return;
    }
    if (!editForm.categoryId) {
      setEditError("Category is required");
      return;
    }
    if (DEMO) {
      const cat = categories.find((c) => c._id === editForm.categoryId);
      persistDemoItems((prev) => (prev || []).map((it) => it._id !== editForm.id ? it : {
        ...it,
        name: editForm.name.trim(),
        description: editForm.description?.trim() || "",
        categoryId: cat ? { _id: cat._id, name: cat.name } : editForm.categoryId,
        imageUrl: editForm.imageUrl || "",
        minQuantity: Number(editForm.minQuantity) || 0,
        currentQuantity: Number(editForm.currentQuantity) || 0,
        maxQuantity: editForm.maxQuantity !== "" ? Number(editForm.maxQuantity) : undefined,
        modelNumber: editForm.modelNumber?.trim() || "",
        manufacturer: editForm.manufacturer?.trim() || "",
        location: editForm.location?.trim() || "",
      }));
      setIsEditOpen(false);
      setToast({ visible: true, message: "[Demo] Component updated (local only)", kind: "success" });
      setTimeout(() => setToast({ visible: false, message: "", kind: "success" }), 2500);
      return;
    }
    try {
      setIsSubmitting(true);
      const toSpecObject = (list) => (list || []).filter(i => (i?.key || "").trim()).reduce((acc, cur) => ({ ...acc, [cur.key]: cur.value || "" }), {});
      await inventoryService.updateEquipment(editForm.id, {
        name: editForm.name.trim(),
        description: editForm.description?.trim() || undefined,
        categoryId: editForm.categoryId,
        imageUrl: editForm.imageUrl || undefined,
        minQuantity: Number(editForm.minQuantity) || 0,
        currentQuantity: Number(editForm.currentQuantity) || 0,
        maxQuantity: editForm.maxQuantity !== "" ? Number(editForm.maxQuantity) : undefined,
        modelNumber: editForm.modelNumber?.trim() || undefined,
        serialNumber: editForm.serialNumber?.trim() || undefined,
        manufacturer: editForm.manufacturer?.trim() || undefined,
        purchaseDate: editForm.purchaseDate || undefined,
        purchasePrice: editForm.purchasePrice !== "" ? Number(editForm.purchasePrice) : undefined,
        location: editForm.location?.trim() || undefined,
        specifications: toSpecObject(editSpecList),
      });
      setIsEditOpen(false);
      setRefreshTick((x) => x + 1);
    } catch (e) {
      setEditError(e.message || "Update failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
    {DEMO && (
      <DemoBanner>General Lab is using local sample data. Browse and search are available; component management is handled in the admin dashboard.</DemoBanner>
    )}
    <InventoryCatalogue
      items={items} categories={categories} pagination={pagination}
      loading={isLoading} error={error} categoryError={categoryError}
      onRetry={() => setRefreshTick((n) => n + 1)} onRetryCategories={() => setCategoryRetry((n) => n + 1)}
      search={searchTerm} onSearch={(value) => { setSkip(0); setSearchTerm(value); }}
      categoryId={categoryFilter} onCategory={(value) => { setSkip(0); setCategoryFilter(value); }}
      location={locationFilter} onLocation={(value) => { setSkip(0); setLocationFilter(value); }} locationOptions={locationOptions}
      status={statusFilter} onStatus={(value) => { setSkip(0); setStatusFilter(value); }} statusOptions={statusOptions}
      limit={limit} skip={skip} onLimit={(value) => { setSkip(0); setLimit(value); }} onSkip={setSkip}
      viewMode={viewMode} onViewMode={setViewMode}
      canEdit={canEdit} canDelete={canDelete} canManageCategories={canManageCategories}
      onCreate={handleOpenCreate} onEdit={handleOpenEdit} onDelete={requestDelete}
      onRequestItem={handleOpenRequestItem}
      onManageCategories={() => { setIsCategoriesOpen(true); setCatError(""); }}
    />
    {/* Create Modal */}
    {isCreateOpen && (
      <InventoryDialog label="Add equipment" onClose={() => { if (!isSubmitting) setIsCreateOpen(false); }}>
        <div className={styles.dialogPanel} onClick={(e) => e.stopPropagation()}>
          <h2 className="m-0 mb-5 font-display text-2xl font-semibold tracking-[-0.02em]">Add equipment</h2>
          {createError && <Alert className="mb-4">{createError}</Alert>}
          <form onSubmit={handleSubmitCreate} className="space-y-4">
            <div>
              <label htmlFor="inventory-field-1" className="nb-label mb-1.5 block">Name</label>
              <input id="inventory-field-1"
                className="nb-input"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder="e.g., Arduino Uno"
                autoFocus
              />
            </div>
            {showAdvancedFields && (
              <div>
                <label htmlFor="inventory-field-2" className="nb-label mb-1.5 block">Description</label>
                <textarea id="inventory-field-2"
                  className="nb-textarea"
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Short description"
                />
              </div>
            )}
            <div>
              <label htmlFor="inventory-field-3" className="nb-label mb-1.5 block">Image URL</label>
              <input id="inventory-field-3"
                type="url"
                className="nb-input"
                value={createForm.imageUrl}
                onChange={(e) => setCreateForm({ ...createForm, imageUrl: e.target.value })}
                onPaste={(e) => {
                  const text = (e.clipboardData || window.clipboardData)?.getData('text');
                  if (text) {
                    e.preventDefault();
                    setCreateForm(prev => ({ ...prev, imageUrl: text.trim() }));
                  }
                }}
                inputMode="url"
                autoComplete="off"
                placeholder="https://cdn.example.com/equipment-123.jpg"
              />
              <div className="mt-2">
                <CloudinaryUploader
                  label="Upload Image"
                  folder="newtonbotics/inventory"
                  resourceType="image"
                  multiple={false}
                  showPreview={false}
                  renderTrigger={({ open }) => (
                    <button type="button" onClick={open} className="nb-btn nb-btn-secondary nb-btn-sm">Upload Image</button>
                  )}
                  onUploadComplete={(file)=>{
                    if(file?.secureUrl){ setCreateForm(prev=>({ ...prev, imageUrl: file.secureUrl })); }
                  }}
                />
              </div>
              {createForm.imageUrl ? (
                <div className="mt-2 h-[120px] w-[160px] overflow-hidden rounded-md border border-line bg-surface">
                  {/* preview uses native img to avoid next/image domain limits during entry */}
                  <img
                    src={createForm.imageUrl}
                    alt="Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                </div>
              ) : null}
            </div>
            <div>
              <label htmlFor="inventory-field-4" className="nb-label mb-1.5 block">Category</label>
              <select id="inventory-field-4"
                className="nb-input"
                value={createForm.categoryId}
                onChange={(e) => setCreateForm({ ...createForm, categoryId: e.target.value })}
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>{cat.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inventory-field-5" className="nb-label mb-1.5 block">Available Quantity</label>
                <input id="inventory-field-5"
                  type="number"
                  min={0}
                  className="nb-input"
                  value={createForm.currentQuantity}
                  onChange={(e) => setCreateForm({ ...createForm, currentQuantity: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="inventory-field-6" className="nb-label mb-1.5 block">Min. Quantity</label>
                <input id="inventory-field-6"
                  type="number"
                  min={0}
                  className="nb-input"
                  value={createForm.minQuantity}
                  onChange={(e) => setCreateForm({ ...createForm, minQuantity: e.target.value })}
                />
              </div>
              {/* Status is computed by backend; not editable here */}
            </div>
            {showAdvancedFields && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="inventory-field-7" className="nb-label mb-1.5 block">Max Quantity</label>
                  <input id="inventory-field-7" type="number" min={0} className="nb-input" value={createForm.maxQuantity} onChange={(e) => setCreateForm({ ...createForm, maxQuantity: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-8" className="nb-label mb-1.5 block">Location</label>
                  <input id="inventory-field-8" className="nb-input" value={createForm.location} onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-9" className="nb-label mb-1.5 block">Model Number</label>
                  <input id="inventory-field-9" className="nb-input" value={createForm.modelNumber} onChange={(e) => setCreateForm({ ...createForm, modelNumber: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-10" className="nb-label mb-1.5 block">Serial Number</label>
                  <input id="inventory-field-10" className="nb-input" value={createForm.serialNumber} onChange={(e) => setCreateForm({ ...createForm, serialNumber: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-11" className="nb-label mb-1.5 block">Manufacturer</label>
                  <input id="inventory-field-11" className="nb-input" value={createForm.manufacturer} onChange={(e) => setCreateForm({ ...createForm, manufacturer: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-12" className="nb-label mb-1.5 block">Purchase Date</label>
                  <input id="inventory-field-12" type="date" className="nb-input" value={createForm.purchaseDate} onChange={(e) => setCreateForm({ ...createForm, purchaseDate: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-13" className="nb-label mb-1.5 block">Purchase Price</label>
                  <input id="inventory-field-13" type="number" min={0} step="0.01" className="nb-input" value={createForm.purchasePrice} onChange={(e) => setCreateForm({ ...createForm, purchasePrice: e.target.value })} />
                </div>
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                className="nb-btn nb-btn-secondary nb-btn-sm"
                onClick={() => setIsCreateOpen(false)}
                disabled={isSubmitting}
              >Cancel</button>
              <button
                type="submit"
                className="nb-btn nb-btn-primary nb-btn-sm"
                disabled={isSubmitting}
              >{isSubmitting ? "Creating..." : "Create"}</button>
            </div>
          </form>
        </div>
      </InventoryDialog>
    )}

    {/* Edit Modal */}
    {isEditOpen && (
      <InventoryDialog label="Edit equipment" onClose={() => { if (!isSubmitting) setIsEditOpen(false); }}>
        <div className={styles.dialogPanel} onClick={(e) => e.stopPropagation()}>
          <h2 className="m-0 mb-5 font-display text-2xl font-semibold tracking-[-0.02em]">Edit equipment</h2>
          {editError && <Alert className="mb-4">{editError}</Alert>}
          <form onSubmit={handleSubmitEdit} className="space-y-4">
            <div>
              <label htmlFor="inventory-field-14" className="nb-label mb-1.5 block">Name</label>
              <input id="inventory-field-14"
                className="nb-input"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            {showAdvancedFields && (
              <div>
                <label htmlFor="inventory-field-15" className="nb-label mb-1.5 block">Description</label>
                <textarea id="inventory-field-15"
                  className="nb-textarea"
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                />
              </div>
            )}
            <div>
              <label htmlFor="inventory-field-16" className="nb-label mb-1.5 block">Image URL</label>
              <input id="inventory-field-16"
                type="url"
                className="nb-input"
                value={editForm.imageUrl}
                onChange={(e) => setEditForm({ ...editForm, imageUrl: e.target.value })}
              />
              <div className="mt-2">
                <CloudinaryUploader
                  label="Upload Image"
                  folder="newtonbotics/inventory"
                  resourceType="image"
                  multiple={false}
                  showPreview={false}
                  renderTrigger={({ open }) => (
                    <button type="button" onClick={open} className="nb-btn nb-btn-secondary nb-btn-sm">Upload Image</button>
                  )}
                  onUploadComplete={(file)=>{
                    if(file?.secureUrl){ setEditForm(prev=>({ ...prev, imageUrl: file.secureUrl })); }
                  }}
                />
              </div>
            </div>
            <div>
              <label htmlFor="inventory-field-17" className="nb-label mb-1.5 block">Category</label>
              <select id="inventory-field-17"
                className="nb-input"
                value={editForm.categoryId}
                onChange={(e) => setEditForm({ ...editForm, categoryId: e.target.value })}
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>{cat.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inventory-field-18" className="nb-label mb-1.5 block">Available Quantity</label>
                <input id="inventory-field-18"
                  type="number"
                  min={0}
                  className="nb-input"
                  value={editForm.currentQuantity}
                  onChange={(e) => setEditForm({ ...editForm, currentQuantity: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="inventory-field-19" className="nb-label mb-1.5 block">Min. Quantity</label>
                <input id="inventory-field-19"
                  type="number"
                  min={0}
                  className="nb-input"
                  value={editForm.minQuantity}
                  onChange={(e) => setEditForm({ ...editForm, minQuantity: e.target.value })}
                />
              </div>
              {/* Status is computed by backend; not editable here */}
            </div>
            {showAdvancedFields && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="inventory-field-20" className="nb-label mb-1.5 block">Max Quantity</label>
                  <input id="inventory-field-20" type="number" min={0} className="nb-input" value={editForm.maxQuantity} onChange={(e) => setEditForm({ ...editForm, maxQuantity: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-21" className="nb-label mb-1.5 block">Location</label>
                  <input id="inventory-field-21" className="nb-input" value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-22" className="nb-label mb-1.5 block">Model Number</label>
                  <input id="inventory-field-22" className="nb-input" value={editForm.modelNumber} onChange={(e) => setEditForm({ ...editForm, modelNumber: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-23" className="nb-label mb-1.5 block">Serial Number</label>
                  <input id="inventory-field-23" className="nb-input" value={editForm.serialNumber} onChange={(e) => setEditForm({ ...editForm, serialNumber: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-24" className="nb-label mb-1.5 block">Manufacturer</label>
                  <input id="inventory-field-24" className="nb-input" value={editForm.manufacturer} onChange={(e) => setEditForm({ ...editForm, manufacturer: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-25" className="nb-label mb-1.5 block">Purchase Date</label>
                  <input id="inventory-field-25" type="date" className="nb-input" value={editForm.purchaseDate} onChange={(e) => setEditForm({ ...editForm, purchaseDate: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="inventory-field-26" className="nb-label mb-1.5 block">Purchase Price</label>
                  <input id="inventory-field-26" type="number" min={0} step="0.01" className="nb-input" value={editForm.purchasePrice} onChange={(e) => setEditForm({ ...editForm, purchasePrice: e.target.value })} />
                </div>
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                className="nb-btn nb-btn-secondary nb-btn-sm"
                onClick={() => setIsEditOpen(false)}
                disabled={isSubmitting}
              >Cancel</button>
              <button
                type="submit"
                className="nb-btn nb-btn-primary nb-btn-sm"
                disabled={isSubmitting}
              >{isSubmitting ? "Saving..." : "Save"}</button>
            </div>
          </form>
        </div>
      </InventoryDialog>
    )}

    {/* Confirm Delete Modal */}
    {confirmDeleteId && (
      <InventoryDialog label="Delete equipment" onClose={() => setConfirmDeleteId("")}>
        <div className={styles.dialogPanel} onClick={(e) => e.stopPropagation()}>
          <h2 className="m-0 mb-2 font-display text-xl font-semibold">Delete equipment?</h2>
          <p className="m-0 mb-5 text-ink-muted">This action cannot be undone.</p>
          <div className="flex items-center justify-end gap-3">
            <button className="nb-btn nb-btn-secondary nb-btn-sm" onClick={() => setConfirmDeleteId("")}>Cancel</button>
            <button className="nb-btn nb-btn-sm bg-[#991B1B] text-paper hover:bg-[#7F1D1D]" onClick={performDelete}>Delete</button>
          </div>
        </div>
      </InventoryDialog>
    )}

    <Toast toast={toast} />

    {/* Categories Manager Modal */}
    {isCategoriesOpen && (
      <InventoryDialog label="Manage equipment categories" onClose={() => setIsCategoriesOpen(false)}>
        <div className={styles.dialogPanel} onClick={(e) => e.stopPropagation()}>
          <h2 className="m-0 mb-5 font-display text-2xl font-semibold tracking-[-0.02em]">Equipment categories</h2>
          {catError && <Alert className="mb-4">{catError}</Alert>}
          {/* Create new category */}
          <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
            <input aria-label="Category name" className="nb-input" placeholder="Name" value={catForm.name} onChange={(e)=>setCatForm({...catForm,name:e.target.value})} />
            <input aria-label="Category description" className="nb-input md:col-span-2" placeholder="Description (optional)" value={catForm.description} onChange={(e)=>setCatForm({...catForm,description:e.target.value})} />
            <div className="flex md:col-span-3 justify-end">
              <button disabled={catSubmitting} onClick={async ()=>{
                try{
                  setCatError("");
                  if(!catForm.name || catForm.name.trim().length<2){ setCatError('Name must be at least 2 characters'); return; }
                  setCatSubmitting(true);
                  if (DEMO) {
                    const next = [{ _id: `cat-demo-${Date.now()}`, name: catForm.name.trim(), description: catForm.description?.trim() || "" }, ...categories];
                    setCategories(next);
                    setDemoCategories(next);
                    setCatForm({ name: "", description: "", parentCategoryId: "" });
                    setToast({ visible:true, message:'[Demo] Category created (local only)', kind:'success' });
                    setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                    return;
                  }
                  await inventoryService.createCategory({ name: catForm.name.trim(), description: catForm.description?.trim()||undefined, parentCategoryId: catForm.parentCategoryId||undefined });
                  const refreshed = await inventoryService.listCategories();
                  setCategories(refreshed);
                  setCatForm({ name: "", description: "", parentCategoryId: "" });
                  setToast({ visible:true, message:'Category created', kind:'success' });
                  setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                }catch(err){ setCatError(err.message||'Create failed'); }
                finally{ setCatSubmitting(false); }
              }} className="nb-btn nb-btn-primary nb-btn-sm">{catSubmitting? 'Creating...':'Create Category'}</button>
            </div>
          </div>

          {/* List categories */}
          <div className="space-y-3">
            {categories.map(cat => (
              <div key={cat._id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line bg-surface p-3">
                {catEditingId === cat._id ? (
                  <div className="grid min-w-0 flex-[1_1_240px] grid-cols-1 md:grid-cols-3 gap-2">
                    <input aria-label="Category name" className="nb-input h-11" value={catEditValues.name} onChange={(e)=>setCatEditValues({...catEditValues,name:e.target.value})} />
                    <input aria-label="Category description" className="nb-input h-11 md:col-span-2" value={catEditValues.description} onChange={(e)=>setCatEditValues({...catEditValues,description:e.target.value})} />
                  </div>
                ) : (
                  <div className="min-w-0 flex-[1_1_200px]">
                    <div className="font-semibold text-ink">{cat.name}</div>
                    {cat.description && <div className="text-sm text-ink-muted">{cat.description}</div>}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {catEditingId === cat._id ? (
                    <>
                      <button className="nb-btn nb-btn-secondary nb-btn-sm" onClick={()=>setCatEditingId("")}>Cancel</button>
                      <button className="nb-btn nb-btn-primary nb-btn-sm" onClick={async()=>{
                        try{
                          if(!catEditValues.name || catEditValues.name.trim().length<2){ setCatError('Name must be at least 2 characters'); return; }
                          if (DEMO) {
                            const next = categories.map((c) => c._id === cat._id ? { ...c, name: catEditValues.name.trim(), description: catEditValues.description?.trim() || "" } : c);
                            setCategories(next);
                            setDemoCategories(next);
                            setCatEditingId("");
                            setToast({ visible:true, message:'[Demo] Category updated (local only)', kind:'success' });
                            setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                            return;
                          }
                          await inventoryService.updateCategory(cat._id, { name: catEditValues.name.trim(), description: catEditValues.description?.trim()||undefined });
                          const refreshed = await inventoryService.listCategories();
                          setCategories(refreshed);
                          setCatEditingId("");
                          setToast({ visible:true, message:'Category updated', kind:'success' });
                          setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                        }catch(err){ setCatError(err.message||'Update failed'); }
                      }}>Save</button>
                    </>
                  ) : (
                    <>
                      <button className="nb-btn nb-btn-secondary nb-btn-sm" onClick={()=>{ setCatEditingId(cat._id); setCatEditValues({ name: cat.name||'', description: cat.description||'', parentCategoryId: cat.parentCategoryId||'' }); }}>Edit</button>
                      {(DEMO || isAdvancedRole) && (
                        <button className="nb-btn nb-btn-sm border border-[#F3C4C4] bg-surface text-[#991B1B] hover:border-[#991B1B]" onClick={async()=>{
                          try{
                            if (DEMO) {
                              const next = categories.filter((c) => c._id !== cat._id);
                              setCategories(next);
                              setDemoCategories(next);
                              setToast({ visible:true, message:'[Demo] Category deleted (local only)', kind:'success' });
                              setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                              return;
                            }
                            await inventoryService.deleteCategory(cat._id);
                            const refreshed = await inventoryService.listCategories();
                            setCategories(refreshed);
                            setToast({ visible:true, message:'Category deleted', kind:'success' });
                            setTimeout(()=>setToast({ visible:false, message:'', kind:'success' }), 2000);
                          }catch(err){ setCatError(err.message||'Delete failed'); }
                        }}>Delete</button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-end">
            <button className="nb-btn nb-btn-secondary nb-btn-sm" onClick={()=>setIsCategoriesOpen(false)}>Close</button>
          </div>
        </div>
      </InventoryDialog>
    )}

    {/* Request Item Modal */}
    {requestItemModal && (
      <InventoryDialog
        label={`Request ${requestItemModal.name}`}
        onClose={() => { if (!requestSubmitting) setRequestItemModal(null); }}
      >
        <div className={styles.dialogPanel} onClick={(e) => e.stopPropagation()}>
          <h2 className="m-0 mb-2 font-display text-2xl font-semibold tracking-[-0.02em]">
            Request Item
          </h2>
          <p className="m-0 mb-4 text-sm text-ink-muted">
            Item: <strong className="text-ink">{requestItemModal.name}</strong> · Available:{" "}
            <strong className="text-ink">{requestItemModal.currentQuantity}</strong>
            {user?.fullName || user?.firstName ? ` · Member: ${user.fullName || `${user.firstName} ${user.lastName || ""}`.trim()}` : ""}
          </p>
          {requestError && <Alert className="mb-4">{requestError}</Alert>}
          <form onSubmit={handleSubmitRequestItem} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-qty" className="nb-label mb-1.5 block">Quantity</label>
                <input
                  id="req-qty"
                  type="number"
                  min={1}
                  max={Math.max(1, Number(requestItemModal.currentQuantity || 1))}
                  className="nb-input"
                  value={requestForm.quantity}
                  onChange={(e) => setRequestForm({ ...requestForm, quantity: e.target.value })}
                  required
                />
              </div>
              <div>
                <label htmlFor="req-return-date" className="nb-label mb-1.5 block">
                  Expected Return Date <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="req-return-date"
                  type="date"
                  className="nb-input"
                  min={new Date().toISOString().split("T")[0]}
                  value={requestForm.expectedReturnDate}
                  onChange={(e) => setRequestForm({ ...requestForm, expectedReturnDate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="req-project" className="nb-label mb-1.5 block">Project</label>
              <input
                id="req-project"
                type="text"
                className="nb-input"
                value={requestForm.projectName}
                onChange={(e) => setRequestForm({ ...requestForm, projectName: e.target.value })}
                placeholder="e.g., Autonomous Rover / Line Follower"
              />
            </div>
            <div>
              <label htmlFor="req-reason" className="nb-label mb-1.5 block">Reason</label>
              <textarea
                id="req-reason"
                className="nb-textarea"
                rows={3}
                value={requestForm.reason}
                onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
                placeholder="Why do you need this component?"
              />
            </div>
            {((requestItemModal.safetyTag && requestItemModal.safetyTag !== "none") ||
              (Array.isArray(requestItemModal.safetyTags) && requestItemModal.safetyTags.some((t) => t && t !== "none"))) && (() => {
              const tag = requestItemModal.safetyTag && requestItemModal.safetyTag !== "none"
                ? requestItemModal.safetyTag
                : requestItemModal.safetyTags.find((t) => t && t !== "none");
              const ruleText = safetyRulesMap[tag] || `Follow standard lab safety protocol for ${tag} equipment.`;
              return (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  <div className="font-semibold mb-1">Safety Rules ({tag.replace("_", " ")})</div>
                  <p className="m-0 mb-2 text-xs">{ruleText}</p>
                  <label className="flex items-start gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requestForm.safetyAcknowledged}
                      onChange={(e) => setRequestForm({ ...requestForm, safetyAcknowledged: e.target.checked })}
                      className="mt-0.5"
                      required
                    />
                    <span>I have read and acknowledge the safety rules for this item.</span>
                  </label>
                </div>
              );
            })()}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                className="nb-btn nb-btn-secondary nb-btn-sm"
                onClick={() => setRequestItemModal(null)}
                disabled={requestSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="nb-btn nb-btn-primary nb-btn-sm"
                disabled={requestSubmitting}
              >
                {requestSubmitting ? "Submitting..." : "Submit Request"}
              </button>
            </div>
          </form>
        </div>
      </InventoryDialog>
    )}
    </>
  );
};

export default GeneralLabInventory;
