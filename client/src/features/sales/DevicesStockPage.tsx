import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  createDeviceApi,
  createProductApi,
  listDevicesApi,
  listProductsApi,
  updateProductApi,
} from '../../api/sales.api';
import { formatCurrency, formatDate } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import {
  DEVICE_STATUS,
  type Device,
  type DeviceStatus,
  type Product,
} from '../../types';

type ActiveTab = 'devices' | 'products';

const STATUS_FILTER_OPTIONS: Array<{
  value: '' | DeviceStatus;
  label: string;
}> = [
  { value: '', label: 'ทั้งหมด' },
  { value: DEVICE_STATUS.IN_STOCK, label: 'พร้อมขาย' },
  { value: DEVICE_STATUS.SOLD, label: 'ขายแล้ว' },
  { value: DEVICE_STATUS.EXTERNAL, label: 'เครื่องนอกร้าน' },
];

export function DevicesStockPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('devices');

  const [devices, setDevices] = useState<Device[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'' | DeviceStatus>('');
  const [imeiSearch, setImeiSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');

  // Add Device modal
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [deviceImei, setDeviceImei] = useState('');
  const [deviceProductId, setDeviceProductId] = useState<number | ''>('');
  const [deviceCost, setDeviceCost] = useState('');
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [isSavingDevice, setIsSavingDevice] = useState(false);

  // Product modal (Create / Edit)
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
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    return {
      total: devices.length,
      inStock: devices.filter((d) => d.status === DEVICE_STATUS.IN_STOCK).length,
      sold: devices.filter((d) => d.status === DEVICE_STATUS.SOLD).length,
      external: devices.filter((d) => d.status === DEVICE_STATUS.EXTERNAL).length,
    };
  }, [devices]);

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
    if (
      !Number.isInteger(warrantyMonths) ||
      warrantyMonths < 0
    ) {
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
      } else {
        await createProductApi({
          sku: productSku.trim(),
          brand: productBrand.trim(),
          model: productModel.trim(),
          price,
          warrantyMonths,
        });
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            สต็อกเครื่องตาม IMEI และรุ่นสินค้า
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            จัดการรุ่นสินค้า (SKU) และรับเครื่องมือถือเข้าสต็อกด้วยเลข IMEI 15 หลัก
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openCreateProductModal}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            + เพิ่มรุ่นสินค้า
          </button>
          <button
            type="button"
            onClick={openCreateDeviceModal}
            className="rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors cursor-pointer"
          >
            + รับเครื่องเข้าสต็อก (IMEI)
          </button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">เครื่องทั้งหมด</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4">
          <p className="text-xs font-medium text-emerald-700">พร้อมขาย</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {stats.inStock}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-sky-200 p-4">
          <p className="text-xs font-medium text-sky-700">ขายแล้ว</p>
          <p className="text-2xl font-bold text-sky-700 mt-1">{stats.sold}</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 p-4">
          <p className="text-xs font-medium text-amber-700">เครื่องนอกร้าน</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">
            {stats.external}
          </p>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex border-b border-slate-200 px-4 pt-2 gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('devices')}
            className={`pb-3 px-1 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'devices'
                ? 'border-sky-600 text-sky-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            สต็อกเครื่องตาม IMEI ({devices.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`pb-3 px-1 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'products'
                ? 'border-sky-600 text-sky-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            รุ่นสินค้า ({products.length})
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'devices' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value || 'all'}
                      type="button"
                      onClick={() => setStatusFilter(opt.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        statusFilter === opt.value
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={imeiSearch}
                  onChange={(e) => setImeiSearch(e.target.value)}
                  placeholder="ค้นหาเลข IMEI หรือชื่อรุ่น..."
                  className="w-full md:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              {isLoading ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  กำลังโหลดสต็อกเครื่อง...
                </div>
              ) : filteredDevices.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  ไม่พบเครื่องที่ตรงกับเงื่อนไข
                </div>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-left text-sm border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                        <th className="py-2.5 pr-3">IMEI</th>
                        <th className="py-2.5 pr-3">รุ่นเครื่อง</th>
                        <th className="py-2.5 pr-3">สถานะ</th>
                        <th className="py-2.5 pr-3 text-right">ทุน / ราคาขาย</th>
                        <th className="py-2.5 pr-3">เจ้าของปัจจุบัน</th>
                        <th className="py-2.5 pr-3">วันที่รับเข้า</th>
                        <th className="py-2.5 text-right">ประกัน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDevices.map((device) => (
                        <tr key={device.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                            {device.imei}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="font-medium text-slate-900">
                              {device.product
                                ? `${device.product.brand} ${device.product.model}`
                                : device.modelName || '-'}
                            </div>
                            {device.product && (
                              <div className="text-xs text-slate-500">
                                SKU: {device.product.sku}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <DeviceStatusBadge status={device.status} />
                          </td>
                          <td className="py-3 pr-3 text-right">
                            <div className="text-slate-900 font-medium">
                              {device.product
                                ? formatCurrency(device.product.price)
                                : '-'}
                            </div>
                            {device.cost !== null && (
                              <div className="text-xs text-slate-500">
                                ทุน {formatCurrency(device.cost)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            {device.customer ? (
                              <div>
                                <div className="text-slate-900">
                                  {device.customer.name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {device.customer.phone}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-xs text-slate-500">
                            {formatDate(device.createdAt)}
                          </td>
                          <td className="py-3 text-right">
                            <Link
                              to={`/sales/warranties?imei=${encodeURIComponent(device.imei)}`}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50"
                            >
                              เช็กประกัน
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="ค้นหา SKU, ยี่ห้อ หรือรุ่น..."
                  className="w-full sm:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              {isLoading ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  กำลังโหลดรายการรุ่นสินค้า...
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  ยังไม่มีรุ่นสินค้าที่ตรงกับการค้นหา
                </div>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-left text-sm border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                        <th className="py-2.5 pr-3">SKU</th>
                        <th className="py-2.5 pr-3">ยี่ห้อ / รุ่น</th>
                        <th className="py-2.5 pr-3 text-right">ราคาขาย</th>
                        <th className="py-2.5 pr-3 text-center">ประกัน (เดือน)</th>
                        <th className="py-2.5 pr-3 text-center">พร้อมขาย</th>
                        <th className="py-2.5 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.map((product) => (
                        <tr key={product.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                            {product.sku}
                          </td>
                          <td className="py-3 pr-3 font-medium text-slate-900">
                            {product.brand} {product.model}
                          </td>
                          <td className="py-3 pr-3 text-right font-semibold text-slate-900">
                            {formatCurrency(product.price)}
                          </td>
                          <td className="py-3 pr-3 text-center text-slate-700">
                            {product.warrantyMonths}
                          </td>
                          <td className="py-3 pr-3 text-center">
                            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                              {product._count?.devices ?? 0} เครื่อง
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(product)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              แก้ไข
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add Device Modal */}
      <Modal
        open={isDeviceModalOpen}
        title="รับเครื่องเข้าสต็อก (IMEI)"
        onClose={() => setIsDeviceModalOpen(false)}
      >
        {deviceError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {deviceError}
          </div>
        )}
        <form onSubmit={handleCreateDevice} className="space-y-4">
          <div>
            <label
              htmlFor="device-imei"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              เลข IMEI (15 หลัก) *
            </label>
            <input
              id="device-imei"
              type="text"
              required
              maxLength={15}
              value={deviceImei}
              onChange={(e) => setDeviceImei(e.target.value)}
              placeholder="356789123456789"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="device-product"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              รุ่นสินค้า *
            </label>
            <select
              id="device-product"
              required
              value={deviceProductId}
              onChange={(e) =>
                setDeviceProductId(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="">-- เลือกรุ่นสินค้า --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.brand} {p.model} ({formatCurrency(p.price)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="device-cost"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              ราคาทุน (บาท — ไม่บังคับ)
            </label>
            <input
              id="device-cost"
              type="number"
              min="0"
              step="0.01"
              value={deviceCost}
              onChange={(e) => setDeviceCost(e.target.value)}
              placeholder="35000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsDeviceModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingDevice}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isSavingDevice ? 'กำลังบันทึก...' : 'รับเครื่องเข้าสต็อก'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Product Modal */}
      <Modal
        open={isProductModalOpen}
        title={editingProduct ? 'แก้ไขข้อมูลรุ่นสินค้า' : 'เพิ่มรุ่นสินค้าใหม่'}
        onClose={() => setIsProductModalOpen(false)}
      >
        {productError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {productError}
          </div>
        )}
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div>
            <label
              htmlFor="product-sku"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              รหัส SKU *
            </label>
            <input
              id="product-sku"
              type="text"
              required
              disabled={Boolean(editingProduct)}
              value={productSku}
              onChange={(e) => setProductSku(e.target.value)}
              placeholder="IP15P-256-BLK"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="product-brand"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                ยี่ห้อ *
              </label>
              <input
                id="product-brand"
                type="text"
                required
                value={productBrand}
                onChange={(e) => setProductBrand(e.target.value)}
                placeholder="Apple"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
            <div>
              <label
                htmlFor="product-model"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                รุ่น *
              </label>
              <input
                id="product-model"
                type="text"
                required
                value={productModel}
                onChange={(e) => setProductModel(e.target.value)}
                placeholder="iPhone 15 Pro 256GB"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="product-price"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                ราคาขาย (บาท) *
              </label>
              <input
                id="product-price"
                type="number"
                required
                min="1"
                step="0.01"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                placeholder="41900"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
            <div>
              <label
                htmlFor="product-warranty"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                ระยะประกัน (เดือน) *
              </label>
              <input
                id="product-warranty"
                type="number"
                required
                min="0"
                step="1"
                value={productWarrantyMonths}
                onChange={(e) => setProductWarrantyMonths(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsProductModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingProduct}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isSavingProduct ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
