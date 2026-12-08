import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  checkWarrantyApi,
  createDeviceApi,
  createProductApi,
  listDevicesApi,
  listProductsApi,
  updateProductApi,
} from '../../api/sales.api';
import { formatCurrency, formatDate } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  DEVICE_STATUS,
  type Device,
  type DeviceStatus,
  type Product,
  type WarrantyCheckResponse,
} from '../../types';

type ActiveTab = 'devices' | 'products';

export function DevicesStockPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialImeiParam = searchParams.get('imei') ?? '';

  const [activeTab, setActiveTab] = useState<ActiveTab>('devices');
  const [devices, setDevices] = useState<Device[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'' | DeviceStatus>('');
  const [imeiSearch, setImeiSearch] = useState(initialImeiParam);
  const [productSearch, setProductSearch] = useState('');

  // Slide-over IMEI Lifecycle Drawer
  const [drawerDevice, setDrawerDevice] = useState<Device | null>(null);
  const [drawerWarranty, setDrawerWarranty] =
    useState<WarrantyCheckResponse | null>(null);
  const [isLoadingDrawer, setIsLoadingDrawer] = useState(false);

  // Add Device modal
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [deviceImei, setDeviceImei] = useState('');
  const [deviceProductId, setDeviceProductId] = useState<number | ''>('');
  const [deviceCost, setDeviceCost] = useState('');
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [isSavingDevice, setIsSavingDevice] = useState(false);

  // Product modal
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productSku, setProductSku] = useState('');
  const [productBrand, setProductBrand] = useState('');
  const [productModel, setProductModel] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productWarrantyMonths, setProductWarrantyMonths] = useState('12');
  const [productError, setProductError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [devicesRes, productsRes] = await Promise.all([
        listDevicesApi(),
        listProductsApi(),
      ]);
      setDevices(devicesRes.data ?? []);
      setProducts(productsRes.data ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลสต็อกได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listDevicesApi(), listProductsApi()])
      .then(([devicesRes, productsRes]) => {
        if (cancelled) return;
        setDevices(devicesRes.data ?? []);
        setProducts(productsRes.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลสต็อกได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function openLifecycleDrawer(device: Device) {
    setDrawerDevice(device);
    setDrawerWarranty(null);
    setIsLoadingDrawer(true);
    checkWarrantyApi(device.imei)
      .then((res) => {
        setDrawerWarranty(res.data ?? null);
      })
      .catch(() => {
        setDrawerWarranty(null);
      })
      .finally(() => {
        setIsLoadingDrawer(false);
      });
  }

  const stats = useMemo(
    () => ({
      total: devices.length,
      inStock: devices.filter((d) => d.status === DEVICE_STATUS.IN_STOCK).length,
      sold: devices.filter((d) => d.status === DEVICE_STATUS.SOLD).length,
      external: devices.filter((d) => d.status === DEVICE_STATUS.EXTERNAL).length,
    }),
    [devices],
  );

  const filteredDevices = useMemo(() => {
    const keyword = imeiSearch.trim().toLowerCase();
    return devices.filter((device) => {
      if (statusFilter && device.status !== statusFilter) return false;
      if (!keyword) return true;
      const productText = device.product
        ? `${device.product.brand} ${device.product.model} ${device.product.sku}`.toLowerCase()
        : (device.modelName ?? '').toLowerCase();
      return (
        device.imei.toLowerCase().includes(keyword) ||
        productText.includes(keyword)
      );
    });
  }, [devices, statusFilter, imeiSearch]);

  const filteredProducts = useMemo(() => {
    const keyword = productSearch.trim().toLowerCase();
    if (!keyword) return products;
    return products.filter((p) =>
      `${p.sku} ${p.brand} ${p.model}`.toLowerCase().includes(keyword),
    );
  }, [products, productSearch]);

  function openCreateDeviceModal() {
    setDeviceImei('');
    setDeviceProductId(products[0]?.id ?? '');
    setDeviceCost('');
    setDeviceError(null);
    setIsDeviceModalOpen(true);
  }

  async function handleCreateDevice(event: FormEvent) {
    event.preventDefault();
    setDeviceError(null);

    const cleanedImei = deviceImei.trim();
    if (!/^\d{15}$/.test(cleanedImei)) {
      setDeviceError('เลข IMEI ต้องเป็นตัวเลข 15 หลักเท่านั้น');
      return;
    }
    if (!deviceProductId) {
      setDeviceError('กรุณาเลือกรุ่นสินค้า');
      return;
    }

    const parsedCost = deviceCost.trim() ? Number(deviceCost) : undefined;
    if (
      parsedCost !== undefined &&
      (Number.isNaN(parsedCost) || parsedCost < 0)
    ) {
      setDeviceError('ราคาทุนต้องเป็นตัวเลขไม่ติดลบ');
      return;
    }

    setIsSavingDevice(true);
    try {
      await createDeviceApi({
        imei: cleanedImei,
        productId: deviceProductId,
        ...(parsedCost !== undefined ? { cost: parsedCost } : {}),
      });
      setIsDeviceModalOpen(false);
      addToast('รับเครื่องเข้าสต็อกแล้ว', `เพิ่ม IMEI ${cleanedImei} เข้าคลังพร้อมขาย`, 'success');
      await loadData();
    } catch (err) {
      setDeviceError(
        err instanceof Error ? err.message : 'รับเครื่องเข้าสต็อกไม่สำเร็จ',
      );
    } finally {
      setIsSavingDevice(false);
    }
  }

  function openCreateProductModal() {
    setEditingProduct(null);
    setProductSku('');
    setProductBrand('');
    setProductModel('');
    setProductPrice('');
    setProductWarrantyMonths('12');
    setProductError(null);
    setIsProductModalOpen(true);
  }

  function openEditProductModal(product: Product) {
    setEditingProduct(product);
    setProductSku(product.sku);
    setProductBrand(product.brand);
    setProductModel(product.model);
    setProductPrice(String(Number(product.price)));
    setProductWarrantyMonths(String(product.warrantyMonths));
    setProductError(null);
    setIsProductModalOpen(true);
  }

  async function handleSaveProduct(event: FormEvent) {
    event.preventDefault();
    setProductError(null);

    const price = Number(productPrice);
    const warrantyMonths = Number(productWarrantyMonths);

    if (Number.isNaN(price) || price <= 0) {
      setProductError('ราคาขายต้องมากกว่า 0');
      return;
    }
    if (!Number.isInteger(warrantyMonths) || warrantyMonths < 0) {
      setProductError('ระยะประกันต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
      return;
    }

    setIsSavingProduct(true);
    try {
      if (editingProduct) {
        await updateProductApi(editingProduct.id, {
          brand: productBrand.trim(),
          model: productModel.trim(),
          price,
          warrantyMonths,
        });
        addToast('อัปเดตรุ่นสินค้าสำเร็จ', `${productBrand} ${productModel}`, 'success');
      } else {
        await createProductApi({
          sku: productSku.trim(),
          brand: productBrand.trim(),
          model: productModel.trim(),
          price,
          warrantyMonths,
        });
        addToast('เพิ่มรุ่นสินค้าใหม่สำเร็จ', `${productBrand} ${productModel}`, 'success');
      }
      setIsProductModalOpen(false);
      await loadData();
    } catch (err) {
      setProductError(
        err instanceof Error ? err.message : 'บันทึกข้อมูลรุ่นสินค้าไม่สำเร็จ',
      );
    } finally {
      setIsSavingProduct(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            สต็อกเครื่องตาม IMEI &amp; แคตตาล็อกรุ่นสินค้า
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            คลิกที่แถวเครื่อง IMEI เพื่อดูประวัติและสถานะประกัน (IMEI Lifecycle)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex bg-white p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('devices')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                activeTab === 'devices'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600'
              }`}
            >
              สต็อก IMEI ({devices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                activeTab === 'products'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600'
              }`}
            >
              รุ่นสินค้า SKU ({products.length})
            </button>
          </div>
          {activeTab === 'devices' ? (
            <button
              type="button"
              onClick={openCreateDeviceModal}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> รับเครื่องเข้าสต็อก
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateProductModal}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มรุ่นสินค้า
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {loadError}
        </div>
      )}

      {activeTab === 'devices' ? (
        <>
          {/* Clickable Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: DEVICE_STATUS.IN_STOCK,
                label: 'พร้อมขาย (In Stock)',
                count: stats.inStock,
                color: 'text-emerald-600',
              },
              {
                key: DEVICE_STATUS.SOLD,
                label: 'ขายแล้ว (Sold)',
                count: stats.sold,
                color: 'text-blue-600',
              },
              {
                key: DEVICE_STATUS.EXTERNAL,
                label: 'เครื่องนอกร้าน (External)',
                count: stats.external,
                color: 'text-amber-600',
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === item.key ? '' : item.key)
                }
                className={`bg-white p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  statusFilter === item.key
                    ? 'border-blue-500 ring-2 ring-blue-100'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs text-slate-500 font-medium">
                  {item.label}
                </div>
                <div
                  className={`text-2xl font-bold mt-1 tabular-nums ${item.color}`}
                >
                  {item.count}
                </div>
              </button>
            ))}
          </div>

          {/* Search & IMEI Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap gap-3 items-center justify-between">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={imeiSearch}
                  onChange={(e) => setImeiSearch(e.target.value)}
                  placeholder="ค้นหาเลข IMEI 15 หลัก, รุ่นสินค้า หรือรหัส SKU..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              {statusFilter && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('')}
                  className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  แสดงทุกสถานะ ({stats.total})
                </button>
              )}
            </div>

            {isLoading ? (
              <div className="p-10 text-center text-sm text-slate-400">
                กำลังโหลดสต็อก IMEI...
              </div>
            ) : filteredDevices.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                ไม่พบเครื่องตามเงื่อนไขที่ค้นหา
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-3.5 font-semibold">เลข IMEI</th>
                      <th className="p-3.5 font-semibold">รุ่น / ยี่ห้อ</th>
                      <th className="p-3.5 font-semibold">ราคาขาย</th>
                      <th className="p-3.5 font-semibold">สถานะ</th>
                      <th className="p-3.5 font-semibold">เจ้าของ / วันที่เข้า</th>
                      <th className="p-3.5 font-semibold text-right">
                        ประวัติ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDevices.map((d) => (
                      <tr
                        key={d.id}
                        onClick={() => openLifecycleDrawer(d)}
                        className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                      >
                        <td className="p-3.5 font-bold text-slate-900 tabular-nums">
                          {d.imei}
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-800">
                            {d.product
                              ? `${d.product.brand} ${d.product.model}`
                              : d.modelName || 'ไม่ระบุรุ่น'}
                          </div>
                          {d.product?.sku && (
                            <div className="text-slate-400 tabular-nums">
                              SKU: {d.product.sku}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5 font-bold text-slate-800 tabular-nums">
                          {d.product ? formatCurrency(d.product.price) : '-'}
                        </td>
                        <td className="p-3.5">
                          <DeviceStatusBadge status={d.status} />
                        </td>
                        <td className="p-3.5 text-slate-500">
                          {d.customer ? (
                            <span className="font-medium text-slate-700">
                              {d.customer.name} ({d.customer.phone})
                            </span>
                          ) : (
                            <span>เข้าคลัง: {formatDate(d.createdAt)}</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right text-blue-600 font-semibold">
                          ดู Lifecycle →
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Products Catalog Tab */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="ค้นหา SKU, ยี่ห้อ หรือชื่อรุ่น..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">รหัส SKU</th>
                  <th className="p-3.5 font-semibold">ยี่ห้อ / รุ่น</th>
                  <th className="p-3.5 font-semibold text-right">ราคาขาย</th>
                  <th className="p-3.5 font-semibold text-center">
                    ประกัน (เดือน)
                  </th>
                  <th className="p-3.5 font-semibold text-center">
                    จำนวนเครื่อง
                  </th>
                  <th className="p-3.5 font-semibold text-right">แก้ไข</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 font-bold text-slate-700 tabular-nums">
                      {p.sku}
                    </td>
                    <td className="p-3.5 font-semibold text-slate-900">
                      {p.brand} {p.model}
                    </td>
                    <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                      {formatCurrency(p.price)}
                    </td>
                    <td className="p-3.5 text-center tabular-nums">
                      {p.warrantyMonths} เดือน
                    </td>
                    <td className="p-3.5 text-center tabular-nums">
                      {p._count?.devices ?? 0}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditProductModal(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> แก้ไข
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* IMEI Lifecycle Slide-over Drawer */}
      {drawerDevice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end backdrop-blur-xs"
          onClick={() => setDrawerDevice(null)}
        >
          <div
            className="bg-white w-full max-w-md h-full p-6 overflow-y-auto shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="text-[11px] text-blue-600 font-bold uppercase tracking-wider">
                  IMEI Lifecycle &amp; Warranty
                </div>
                <h3 className="text-lg font-bold text-slate-900 tabular-nums">
                  {drawerDevice.imei}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerDevice(null)}
                className="p-2 hover:bg-slate-100 rounded-xl cursor-pointer"
                aria-label="ปิดลิ้นชัก"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl text-xs space-y-2 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 text-sm">
                  {drawerDevice.product
                    ? `${drawerDevice.product.brand} ${drawerDevice.product.model}`
                    : drawerDevice.modelName || 'เครื่องนอกร้าน'}
                </span>
                <DeviceStatusBadge status={drawerDevice.status} />
              </div>
              {drawerDevice.product && (
                <div className="text-slate-600">
                  ราคาขาย:{' '}
                  <span className="font-bold tabular-nums">
                    {formatCurrency(drawerDevice.product.price)}
                  </span>
                </div>
              )}
              {drawerDevice.cost && (
                <div className="text-slate-600">
                  ราคาทุน:{' '}
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(drawerDevice.cost)}
                  </span>
                </div>
              )}
              {drawerDevice.customer && (
                <div className="text-slate-700 font-medium">
                  เจ้าของ: {drawerDevice.customer.name} (
                  {drawerDevice.customer.phone})
                </div>
              )}
              <div className="text-slate-400">
                บันทึกเข้าคลังเมื่อ {formatDate(drawerDevice.createdAt)}
              </div>
            </div>

            {/* Warranty & History Timeline */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />{' '}
                  ประวัติการประกันและงานซ่อม
                </h4>
                <Link
                  to={`/sales/warranties?imei=${encodeURIComponent(drawerDevice.imei)}`}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  เปิดหน้าเช็กประกัน →
                </Link>
              </div>

              {isLoadingDrawer ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  กำลังโหลดข้อมูลประกันและประวัติ...
                </div>
              ) : (
                <div className="space-y-4 pl-2">
                  <div className="relative pl-6 border-l-2 border-blue-200 pb-2">
                    <span className="w-3 h-3 rounded-full bg-blue-600 absolute -left-[7px] top-1" />
                    <div className="text-[11px] text-slate-400">
                      {formatDate(drawerDevice.createdAt)}
                    </div>
                    <div className="text-xs font-bold text-slate-900">
                      ลงทะเบียนเครื่องเข้าระบบ
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      สถานะเริ่มต้น:{' '}
                      {drawerDevice.status === 'external'
                        ? 'เครื่องซ่อมจากลูกค้า'
                        : 'รับเครื่องเข้าสต็อกร้าน'}
                    </div>
                  </div>

                  {(drawerWarranty?.warranties ?? []).map((w) => (
                    <div
                      key={w.id}
                      className="relative pl-6 border-l-2 border-emerald-200 pb-2"
                    >
                      <span
                        className={`w-3 h-3 rounded-full absolute -left-[7px] top-1 ${
                          w.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      <div className="text-[11px] text-slate-400">
                        {formatDate(w.startDate)} – {formatDate(w.endDate)}
                      </div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${
                            w.isActive ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        {w.type === 'sale'
                          ? `ประกันการขาย (${w.sale?.saleNo ?? '-'})`
                          : `ประกันงานซ่อม (${w.repairJob?.jobNo ?? '-'})`}
                      </div>
                      <div
                        className={`text-xs mt-0.5 font-medium ${
                          w.isActive ? 'text-emerald-700' : 'text-red-500'
                        }`}
                      >
                        {w.isActive
                          ? `อยู่ในประกัน (เหลือ ${w.daysRemaining} วัน)`
                          : 'หมดประกันแล้ว'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Device Modal */}
      <Modal
        open={isDeviceModalOpen}
        title="รับเครื่องเข้าสต็อกตาม IMEI"
        onClose={() => setIsDeviceModalOpen(false)}
      >
        <form onSubmit={handleCreateDevice} className="space-y-4">
          {deviceError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {deviceError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รุ่นสินค้า
            </label>
            <select
              value={deviceProductId}
              onChange={(e) =>
                setDeviceProductId(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            >
              <option value="">-- เลือกรุ่นสินค้า --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.brand} {p.model} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เลข IMEI 15 หลัก
            </label>
            <input
              required
              type="text"
              maxLength={15}
              value={deviceImei}
              onChange={(e) => setDeviceImei(e.target.value)}
              placeholder="เช่น 358901234567899"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ราคาทุน (฿ ไม่บังคับ)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={deviceCost}
              onChange={(e) => setDeviceCost(e.target.value)}
              placeholder="เช่น 37500"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsDeviceModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingDevice}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              {isSavingDevice ? 'กำลังบันทึก...' : 'บันทึกเข้าสต็อก'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal
        open={isProductModalOpen}
        title={editingProduct ? 'แก้ไขรุ่นสินค้า' : 'เพิ่มรุ่นสินค้าใหม่'}
        onClose={() => setIsProductModalOpen(false)}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          {productError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {productError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รหัส SKU
            </label>
            <input
              required
              disabled={Boolean(editingProduct)}
              type="text"
              value={productSku}
              onChange={(e) => setProductSku(e.target.value)}
              placeholder="เช่น IP16PM-256-TI"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ยี่ห้อ
              </label>
              <input
                required
                type="text"
                value={productBrand}
                onChange={(e) => setProductBrand(e.target.value)}
                placeholder="Apple"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชื่อรุ่น
              </label>
              <input
                required
                type="text"
                value={productModel}
                onChange={(e) => setProductModel(e.target.value)}
                placeholder="iPhone 16 Pro Max"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ราคาขาย (฿)
              </label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ระยะประกัน (เดือน)
              </label>
              <input
                required
                type="number"
                min="0"
                value={productWarrantyMonths}
                onChange={(e) => setProductWarrantyMonths(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsProductModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingProduct}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isSavingProduct ? 'กำลังบันทึก...' : 'บันทึกรุ่นสินค้า'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
