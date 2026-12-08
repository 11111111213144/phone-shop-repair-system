import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  createCustomerApi,
  createSaleApi,
  getSaleReceiptPdfApi,
  listCustomersApi,
  listDevicesApi,
  listSalesApi,
} from '../../api/sales.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  openPdfBlobInNewTab,
} from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { PaymentMethodBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  DEVICE_STATUS,
  PAYMENT_METHODS,
  type Customer,
  type Device,
  type PaymentMethod,
  type Product,
  type Sale,
} from '../../types';

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  icon: typeof Banknote;
}> = [
  { value: PAYMENT_METHODS.CASH, label: 'เงินสด', icon: Banknote },
  { value: PAYMENT_METHODS.TRANSFER, label: 'โอน/QR', icon: QrCode },
  { value: PAYMENT_METHODS.CARD, label: 'บัตรเครดิต', icon: CreditCard },
];

interface ProductGroup {
  key: string;
  product: Product | null;
  devices: Device[];
}

export function SalesPage() {
  const { addToast } = useToast();

  const [devices, setDevices] = useState<Device[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Catalog & POS checkout state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('ทั้งหมด');
  const [imeiPickerGroup, setImeiPickerGroup] = useState<ProductGroup | null>(
    null,
  );
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | ''>('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | ''>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    PAYMENT_METHODS.TRANSFER,
  );
  const [totalInput, setTotalInput] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Receipt modal
  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Walk-in customer modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [customerModalError, setCustomerModalError] = useState<string | null>(
    null,
  );
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  const refreshSalesData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [devicesRes, customersRes, salesRes] = await Promise.all([
        listDevicesApi({ status: DEVICE_STATUS.IN_STOCK }),
        listCustomersApi(),
        listSalesApi(),
      ]);
      setDevices(devicesRes.data ?? []);
      setCustomers(customersRes.data ?? []);
      setSales(salesRes.data ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลการขายได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listDevicesApi({ status: DEVICE_STATUS.IN_STOCK }),
      listCustomersApi(),
      listSalesApi(),
    ])
      .then(([devicesRes, customersRes, salesRes]) => {
        if (cancelled) return;
        setDevices(devicesRes.data ?? []);
        setCustomers(customersRes.data ?? []);
        setSales(salesRes.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลการขายได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const brands = useMemo(() => {
    const set = new Set<string>();
    devices.forEach((d) => {
      if (d.product?.brand) set.add(d.product.brand);
    });
    return ['ทั้งหมด', ...Array.from(set)];
  }, [devices]);

  const productGroups = useMemo<ProductGroup[]>(() => {
    const keyword = catalogSearch.trim().toLowerCase();
    const map = new Map<string, ProductGroup>();

    for (const dev of devices) {
      if (brandFilter !== 'ทั้งหมด' && dev.product?.brand !== brandFilter) {
        continue;
      }
      const text = dev.product
        ? `${dev.product.brand} ${dev.product.model} ${dev.product.sku}`.toLowerCase()
        : (dev.modelName ?? '').toLowerCase();

      if (
        keyword &&
        !dev.imei.toLowerCase().includes(keyword) &&
        !text.includes(keyword)
      ) {
        continue;
      }

      const key = dev.product ? `p-${dev.product.id}` : `m-${dev.modelName}`;
      const existing = map.get(key);
      if (existing) {
        existing.devices.push(dev);
      } else {
        map.set(key, {
          key,
          product: dev.product ?? null,
          devices: [dev],
        });
      }
    }

    return Array.from(map.values());
  }, [devices, brandFilter, catalogSearch]);

  const filteredCustomers = useMemo(() => {
    const keyword = customerFilter.trim().toLowerCase();
    if (!keyword) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(keyword) ||
        c.phone.toLowerCase().includes(keyword),
    );
  }, [customers, customerFilter]);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId],
  );

  function selectDeviceForCheckout(device: Device) {
    setSelectedDeviceId(device.id);
    if (device.product?.price !== undefined) {
      setTotalInput(String(Number(device.product.price)));
    } else {
      setTotalInput('');
    }
    setSubmitError(null);
  }

  function handleCatalogEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    const q = catalogSearch.trim();
    if (q.length < 10) return;
    const exact = devices.find((d) => d.imei === q);
    if (exact) {
      event.preventDefault();
      selectDeviceForCheckout(exact);
      setCatalogSearch('');
      addToast(
        'สแกน IMEI สำเร็จ',
        `เลือกเครื่อง ${exact.imei} ลงรายการชำระเงินแล้ว`,
        'info',
      );
    }
  }

  async function handleDownloadReceiptPdf(sale: Sale) {
    setIsDownloadingPdf(true);
    try {
      const blob = await getSaleReceiptPdfApi(sale.id);
      openPdfBlobInNewTab(blob, `receipt-${sale.saleNo}.pdf`);
    } catch (err) {
      addToast(
        'ดาวน์โหลดใบเสร็จไม่สำเร็จ',
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้าง PDF',
        'warning',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function handleCreateSale(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    if (!selectedDeviceId) {
      setSubmitError('กรุณาเลือกเครื่องที่ต้องการขาย (IMEI)');
      return;
    }
    if (!selectedCustomerId) {
      setSubmitError('กรุณาเลือกลูกค้า');
      return;
    }

    const parsedTotal = totalInput.trim() ? Number(totalInput) : undefined;
    if (
      parsedTotal !== undefined &&
      (Number.isNaN(parsedTotal) || parsedTotal <= 0)
    ) {
      setSubmitError('ยอดรวมต้องเป็นตัวเลขมากกว่า 0');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createSaleApi({
        deviceId: selectedDeviceId,
        customerId: selectedCustomerId,
        paymentMethod,
        ...(parsedTotal !== undefined ? { total: parsedTotal } : {}),
      });

      if (res.data) {
        setActiveReceipt(res.data);
        addToast(
          'บันทึกการขายสำเร็จ',
          `เลขที่ ${res.data.saleNo} ยอดรวม ${formatCurrency(res.data.total)}`,
          'success',
        );
      }

      setSelectedDeviceId('');
      setTotalInput('');
      setCatalogSearch('');
      await refreshSalesData();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'บันทึกการขายไม่สำเร็จ',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateCustomer(event: FormEvent) {
    event.preventDefault();
    setCustomerModalError(null);
    setIsCreatingCustomer(true);

    try {
      const res = await createCustomerApi({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        ...(newCustomerEmail.trim()
          ? { email: newCustomerEmail.trim() }
          : {}),
      });
      const created = res.data;
      if (created) {
        setCustomers((prev) => [created, ...prev]);
        setSelectedCustomerId(created.id);
        addToast('เพิ่มลูกค้าใหม่สำเร็จ', created.name, 'success');
      }
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerEmail('');
      setIsCustomerModalOpen(false);
    } catch (err) {
      setCustomerModalError(
        err instanceof Error ? err.message : 'เพิ่มลูกค้าไม่สำเร็จ',
      );
    } finally {
      setIsCreatingCustomer(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            หน้าขายสินค้า (POS)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            เลือกเครื่องตามเลข IMEI เพื่อตัดสต็อก ออกใบเสร็จ PDF
            และผูกประกันอัตโนมัติ
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/sales/devices"
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            สต็อกเครื่อง ({devices.length} พร้อมขาย)
          </Link>
          <Link
            to="/sales/warranties"
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            ตรวจสอบประกัน
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {loadError}
        </div>
      )}

      {/* 2-Column POS Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Product Catalog (65%) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                onKeyDown={handleCatalogEnter}
                placeholder="สแกนเลข IMEI 15 หลัก (กด Enter เพื่อเลือกทันที) หรือค้นหาชื่อรุ่น..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-blue-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {brands.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBrandFilter(b)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    brandFilter === b
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              กำลังโหลดสินค้าพร้อมขาย...
            </div>
          ) : productGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 space-y-2">
              <Smartphone className="w-8 h-8 text-slate-300 mx-auto" />
              <div>ไม่พบเครื่องพร้อมขายที่ตรงกับเงื่อนไข</div>
              <Link
                to="/sales/devices"
                className="inline-block text-xs font-semibold text-blue-600 hover:underline"
              >
                ไปรับเครื่องเข้าสต็อก →
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {productGroups.map((group) => {
                const count = group.devices.length;
                const prod = group.product;
                const warrantyMonths = prod?.warrantyMonths ?? 12;
                const price = prod?.price ?? 0;

                return (
                  <button
                    key={group.key}
                    type="button"
                    onClick={() => setImeiPickerGroup(group)}
                    className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-500 hover:shadow-md text-left transition-all flex flex-col justify-between cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {prod?.brand ?? 'มือถือ'}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-600 tabular-nums">
                          คงเหลือ {count} เครื่อง
                        </span>
                      </div>
                      <div className="font-bold text-sm text-slate-900 leading-snug">
                        {prod
                          ? `${prod.brand} ${prod.model}`
                          : group.devices[0]?.modelName || 'ไม่ระบุรุ่น'}
                      </div>
                      {prod?.sku && (
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          SKU: {prod.sku}
                        </div>
                      )}
                      <div className="text-[11px] text-blue-600 mt-1.5 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> เลือก IMEI + ประกัน{' '}
                        {warrantyMonths} เดือน
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrency(price)}
                      </span>
                      <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Plus className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Checkout Panel (35%) */}
        <div className="lg:col-span-4">
          <form
            onSubmit={handleCreateSale}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sticky top-20 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
                รายการชำระเงิน
              </h2>
              {selectedDevice && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeviceId('');
                    setTotalInput('');
                  }}
                  className="text-xs text-red-500 hover:underline cursor-pointer"
                >
                  ล้างเครื่อง
                </button>
              )}
            </div>

            {submitError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {submitError}
              </div>
            )}

            {/* Selected Device */}
            {selectedDevice ? (
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    {selectedDevice.product
                      ? `${selectedDevice.product.brand} ${selectedDevice.product.model}`
                      : selectedDevice.modelName || 'ไม่ระบุรุ่น'}
                  </div>
                  <div className="text-[11px] text-blue-600 font-semibold tabular-nums mt-0.5">
                    IMEI: {selectedDevice.imei}
                  </div>
                  {selectedDevice.product && (
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      รับประกัน {selectedDevice.product.warrantyMonths} เดือน
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeviceId('');
                    setTotalInput('');
                  }}
                  className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
                  aria-label="ยกเลิกเครื่องที่เลือก"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                ยังไม่ได้เลือกเครื่อง
                <br />
                คลิกเลือกรุ่นด้านซ้ายเพื่อเลือก IMEI
              </div>
            )}

            {/* Customer Selection */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  ลูกค้าผู้ซื้อ (สำหรับผูกประกัน)
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(true)}
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" /> เพิ่มลูกค้าใหม่
                </button>
              </div>
              <input
                type="text"
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                placeholder="กรองชื่อหรือเบอร์โทรลูกค้า..."
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500"
              />
              <select
                value={selectedCustomerId}
                onChange={(e) =>
                  setSelectedCustomerId(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
              >
                <option value="">-- เลือกลูกค้า --</option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            {/* Price Input */}
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>ราคาปกติรุ่น</span>
                <span className="tabular-nums font-medium">
                  {selectedDevice?.product
                    ? formatCurrency(selectedDevice.product.price)
                    : '-'}
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ยอดชำระสุทธิ (฿)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  placeholder="ระบุยอดขายสุทธิ"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-right text-base font-bold text-blue-600 tabular-nums outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                วิธีชำระเงิน
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_OPTIONS.map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.value;
                  return (
                    <button
                      key={pm.value}
                      type="button"
                      onClick={() => setPaymentMethod(pm.value)}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50 border-blue-500 text-blue-700'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !selectedDeviceId}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-sm shadow-sm transition-colors cursor-pointer"
            >
              {isSubmitting
                ? 'กำลังบันทึก...'
                : 'ยืนยันการขาย & ออกใบเสร็จ'}
            </button>
          </form>
        </div>
      </div>

      {/* Recent Sales History Table */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            ประวัติการขายล่าสุด ({sales.length} บิล)
          </h2>
        </div>

        {sales.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            ยังไม่มีรายการขาย
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[700px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">เลขที่บิล / วันที่</th>
                  <th className="p-3.5 font-semibold">เครื่อง &amp; IMEI</th>
                  <th className="p-3.5 font-semibold">ลูกค้า</th>
                  <th className="p-3.5 font-semibold">วิธีชำระ</th>
                  <th className="p-3.5 font-semibold text-right">ยอดรวม</th>
                  <th className="p-3.5 font-semibold text-right">ใบเสร็จ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/60">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900 tabular-nums">
                        {sale.saleNo}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatDateTime(sale.soldAt)}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-800">
                        {sale.device.product
                          ? `${sale.device.product.brand} ${sale.device.product.model}`
                          : sale.device.modelName || '-'}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {sale.device.imei}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-medium text-slate-800">
                        {sale.customer.name}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {sale.customer.phone}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <PaymentMethodBadge method={sale.paymentMethod} />
                    </td>
                    <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                      {formatCurrency(sale.total)}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(sale)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
                      >
                        ดูใบเสร็จ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* IMEI Picker Modal */}
      <Modal
        open={Boolean(imeiPickerGroup)}
        title={`เลือกเลข IMEI — ${
          imeiPickerGroup?.product
            ? `${imeiPickerGroup.product.brand} ${imeiPickerGroup.product.model}`
            : imeiPickerGroup?.devices[0]?.modelName || 'สินค้า'
        }`}
        onClose={() => setImeiPickerGroup(null)}
      >
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {(imeiPickerGroup?.devices ?? []).map((dev) => (
            <button
              key={dev.id}
              type="button"
              onClick={() => {
                selectDeviceForCheckout(dev);
                setImeiPickerGroup(null);
              }}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-between text-left transition-all cursor-pointer"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  {dev.imei}
                </div>
                <div className="text-xs text-slate-500">
                  รับเข้าคลัง: {formatDate(dev.createdAt)}
                </div>
              </div>
              <span className="text-xs font-bold text-blue-600">เลือก →</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Walk-in Customer Modal */}
      <Modal
        open={isCustomerModalOpen}
        title="เพิ่มลูกค้าใหม่ (Walk-in)"
        onClose={() => setIsCustomerModalOpen(false)}
      >
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          {customerModalError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {customerModalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ชื่อ-นามสกุล
            </label>
            <input
              required
              type="text"
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              placeholder="เช่น คุณสมหญิง ใจดี"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เบอร์โทรศัพท์
            </label>
            <input
              required
              type="text"
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              placeholder="0812345678"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              อีเมล (ไม่บังคับ)
            </label>
            <input
              type="email"
              value={newCustomerEmail}
              onChange={(e) => setNewCustomerEmail(e.target.value)}
              placeholder="customer@example.com"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCustomerModalOpen(false)}
              className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isCreatingCustomer}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isCreatingCustomer ? 'กำลังบันทึก...' : 'บันทึกลูกค้า'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Sale Receipt Modal */}
      <Modal
        open={Boolean(activeReceipt)}
        title="ใบเสร็จรับเงิน & ข้อมูลการรับประกัน"
        onClose={() => setActiveReceipt(null)}
        maxWidthClass="max-w-md"
      >
        {activeReceipt && (
          <div className="space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900">
                บันทึกการขายเรียบร้อย
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                ใบเสร็จเลขที่ {activeReceipt.saleNo}
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl text-left text-xs space-y-2 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">ลูกค้า:</span>
                <span className="font-semibold text-slate-900">
                  {activeReceipt.customer.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">รุ่นเครื่อง:</span>
                <span className="font-semibold text-slate-900">
                  {activeReceipt.device.product
                    ? `${activeReceipt.device.product.brand} ${activeReceipt.device.product.model}`
                    : activeReceipt.device.modelName || '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">IMEI:</span>
                <span className="font-semibold tabular-nums">
                  {activeReceipt.device.imei}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">วิธีชำระ:</span>
                <PaymentMethodBadge method={activeReceipt.paymentMethod} />
              </div>
              {activeReceipt.warranty && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>รับประกันถึง:</span>
                  <span>{formatDate(activeReceipt.warranty.endDate)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold">
                <span>ยอดสุทธิ</span>
                <span className="text-blue-600 tabular-nums">
                  {formatCurrency(activeReceipt.total)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={() => void handleDownloadReceiptPdf(activeReceipt)}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลดใบเสร็จ PDF'}
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
