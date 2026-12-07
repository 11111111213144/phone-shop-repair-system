import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
import {
  DEVICE_STATUS,
  PAYMENT_METHODS,
  type Customer,
  type Device,
  type PaymentMethod,
  type Sale,
} from '../../types';

const PAYMENT_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: PAYMENT_METHODS.CASH, label: 'เงินสด' },
  { value: PAYMENT_METHODS.TRANSFER, label: 'โอนเงิน' },
  { value: PAYMENT_METHODS.CARD, label: 'บัตรเครดิต' },
];

export function SalesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // POS Form state
  const [deviceFilter, setDeviceFilter] = useState('');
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
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredDevices = useMemo(() => {
    const keyword = deviceFilter.trim().toLowerCase();
    if (!keyword) return devices;
    return devices.filter((device) => {
      const imeiMatch = device.imei.toLowerCase().includes(keyword);
      const productText = device.product
        ? `${device.product.brand} ${device.product.model} ${device.product.sku}`.toLowerCase()
        : '';
      return imeiMatch || productText.includes(keyword);
    });
  }, [devices, deviceFilter]);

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

  function handleSelectDevice(deviceIdValue: string) {
    if (!deviceIdValue) {
      setSelectedDeviceId('');
      setTotalInput('');
      return;
    }
    const id = Number(deviceIdValue);
    setSelectedDeviceId(id);
    const found = devices.find((d) => d.id === id);
    if (found?.product?.price !== undefined) {
      setTotalInput(String(Number(found.product.price)));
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
      }

      setSelectedDeviceId('');
      setTotalInput('');
      setDeviceFilter('');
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">หน้าขายสินค้า (POS)</h1>
          <p className="text-sm text-slate-600 mt-1">
            เลือกเครื่องตามเลข IMEI เพื่อตัดสต็อก ออกใบเสร็จ และออกใบรับประกันอัตโนมัติ
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/sales/devices"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            สต็อกเครื่อง ({devices.length} พร้อมขาย)
          </Link>
          <Link
            to="/sales/warranties"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            ตรวจสอบประกัน
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void refreshSalesData()}
            className="rounded-lg bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
          >
            ลองใหม่
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* POS Form */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">
            เปิดบิลขายเครื่องใหม่
          </h2>

          {submitError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {submitError}
            </div>
          )}

          <form onSubmit={handleCreateSale} className="space-y-4">
            {/* Device Selection */}
            <div className="space-y-2">
              <label
                htmlFor="device-search"
                className="block text-sm font-medium text-slate-700"
              >
                1. เลือกเครื่องพร้อมขาย (IMEI)
              </label>
              <input
                id="device-search"
                type="text"
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value)}
                placeholder="ค้นหา IMEI, ยี่ห้อ, รุ่น หรือ SKU..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <select
                value={selectedDeviceId}
                onChange={(e) => handleSelectDevice(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="">
                  {isLoading
                    ? 'กำลังโหลดเครื่องในสต็อก...'
                    : filteredDevices.length === 0
                      ? 'ไม่พบเครื่องพร้อมขาย'
                      : `-- เลือกเครื่อง (${filteredDevices.length} เครื่อง) --`}
                </option>
                {filteredDevices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.imei} —{' '}
                    {device.product
                      ? `${device.product.brand} ${device.product.model} (${formatCurrency(device.product.price)})`
                      : device.modelName || 'ไม่ระบุรุ่น'}
                  </option>
                ))}
              </select>

              {selectedDevice && (
                <div className="rounded-lg bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-sky-900 space-y-1">
                  <div className="font-semibold">
                    {selectedDevice.product?.brand}{' '}
                    {selectedDevice.product?.model || selectedDevice.modelName}
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-sky-800">
                    <span>IMEI: {selectedDevice.imei}</span>
                    <span>
                      ประกัน:{' '}
                      {selectedDevice.product?.warrantyMonths
                        ? `${selectedDevice.product.warrantyMonths} เดือน`
                        : 'ไม่มีประกัน'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Customer Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="customer-search"
                  className="block text-sm font-medium text-slate-700"
                >
                  2. เลือกลูกค้า
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerModalError(null);
                    setIsCustomerModalOpen(true);
                  }}
                  className="text-xs font-semibold text-sky-600 hover:text-sky-700 cursor-pointer"
                >
                  + เพิ่มลูกค้าใหม่
                </button>
              </div>
              <input
                id="customer-search"
                type="text"
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <select
                value={selectedCustomerId}
                onChange={(e) =>
                  setSelectedCustomerId(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="">
                  {isLoading
                    ? 'กำลังโหลดรายชื่อลูกค้า...'
                    : `-- เลือกลูกค้า (${filteredCustomers.length} ราย) --`}
                </option>
                {filteredCustomers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} ({customer.phone})
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method */}
            <div>
              <span className="block text-sm font-medium text-slate-700 mb-2">
                3. วิธีชำระเงิน
              </span>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPaymentMethod(option.value)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      paymentMethod === option.value
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Total */}
            <div>
              <label
                htmlFor="sale-total"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                4. ยอดขายสุทธิ (บาท)
              </label>
              <input
                id="sale-total"
                type="number"
                min="1"
                step="0.01"
                value={totalInput}
                onChange={(e) => setTotalInput(e.target.value)}
                placeholder="ดึงตามราคามาตรฐานอัตโนมัติ หรือระบุส่วนลด"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isLoading}
              className="w-full rounded-xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isSubmitting
                ? 'กำลังบันทึกการขาย...'
                : 'ยืนยันการขายและออกใบประกัน'}
            </button>
          </form>
        </section>

        {/* Sales History */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              ประวัติการขายล่าสุด ({sales.length})
            </h2>
            <button
              type="button"
              onClick={() => void refreshSalesData()}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              รีเฟรช
            </button>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              กำลังโหลดประวัติการขาย...
            </div>
          ) : sales.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              ยังไม่มีรายการขายในระบบ
            </div>
          ) : (
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-left text-sm border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-2.5 pr-3">เลขที่บิล</th>
                    <th className="py-2.5 pr-3">เครื่อง / IMEI</th>
                    <th className="py-2.5 pr-3">ลูกค้า</th>
                    <th className="py-2.5 pr-3">ชำระเงิน</th>
                    <th className="py-2.5 pr-3 text-right">ยอดรวม</th>
                    <th className="py-2.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 align-top">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {sale.saleNo}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatDateTime(sale.soldAt)}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-medium text-slate-900">
                          {sale.device.product
                            ? `${sale.device.product.brand} ${sale.device.product.model}`
                            : sale.device.modelName || '-'}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          {sale.device.imei}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="text-slate-900">{sale.customer.name}</div>
                        <div className="text-xs text-slate-500">
                          {sale.customer.phone}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <PaymentMethodBadge method={sale.paymentMethod} />
                      </td>
                      <td className="py-3 pr-3 align-top text-right font-semibold text-slate-900">
                        {formatCurrency(sale.total)}
                      </td>
                      <td className="py-3 align-top text-right">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(sale)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 cursor-pointer"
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
      </div>

      {/* Add Customer Modal */}
      <Modal
        open={isCustomerModalOpen}
        title="เพิ่มลูกค้าใหม่ (Walk-in)"
        onClose={() => setIsCustomerModalOpen(false)}
      >
        {customerModalError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {customerModalError}
          </div>
        )}
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          <div>
            <label
              htmlFor="new-customer-name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              ชื่อ-นามสกุล *
            </label>
            <input
              id="new-customer-name"
              type="text"
              required
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="new-customer-phone"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              เบอร์โทรศัพท์ *
            </label>
            <input
              id="new-customer-phone"
              type="tel"
              required
              minLength={9}
              maxLength={15}
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              placeholder="0891234567"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="new-customer-email"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              อีเมล (ไม่บังคับ)
            </label>
            <input
              id="new-customer-email"
              type="email"
              value={newCustomerEmail}
              onChange={(e) => setNewCustomerEmail(e.target.value)}
              placeholder="customer@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCustomerModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isCreatingCustomer}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isCreatingCustomer ? 'กำลังบันทึก...' : 'บันทึกลูกค้า'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt & Warranty Modal */}
      <Modal
        open={Boolean(activeReceipt)}
        title="ใบเสร็จรับเงินและใบรับประกัน"
        onClose={() => setActiveReceipt(null)}
      >
        {activeReceipt && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">เลขที่ใบเสร็จ</span>
                <span className="font-mono font-semibold text-slate-900">
                  {activeReceipt.saleNo}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">วันที่ขาย</span>
                <span className="text-slate-900">
                  {formatDateTime(activeReceipt.soldAt)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">พนักงานขาย</span>
                <span className="text-slate-900">
                  {activeReceipt.soldBy.fullName}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="font-semibold text-slate-900">ข้อมูลสินค้าและลูกค้า</div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">รุ่นเครื่อง</span>
                <span className="font-medium text-slate-900 text-right">
                  {activeReceipt.device.product
                    ? `${activeReceipt.device.product.brand} ${activeReceipt.device.product.model}`
                    : activeReceipt.device.modelName || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">IMEI</span>
                <span className="font-mono text-slate-900">
                  {activeReceipt.device.imei}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">ลูกค้า</span>
                <span className="text-slate-900">
                  {activeReceipt.customer.name} ({activeReceipt.customer.phone})
                </span>
              </div>
              <div className="flex justify-between gap-2 items-center pt-2 border-t border-slate-100">
                <span className="text-slate-500">วิธีชำระเงิน</span>
                <PaymentMethodBadge method={activeReceipt.paymentMethod} />
              </div>
              <div className="flex justify-between gap-2 text-base font-bold text-slate-900">
                <span>ยอดชำระสุทธิ</span>
                <span>{formatCurrency(activeReceipt.total)}</span>
              </div>
            </div>

            {activeReceipt.warranty ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1">
                <div className="font-semibold text-emerald-900">
                  คุ้มครองการรับประกันเครื่อง
                </div>
                <div className="text-xs text-emerald-800">
                  ระยะเวลาประกัน: {formatDate(activeReceipt.warranty.startDate)}{' '}
                  – {formatDate(activeReceipt.warranty.endDate)}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                รุ่นสินค้านี้ไม่มีระยะเวลารับประกัน
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Link
                to={`/sales/warranties?imei=${encodeURIComponent(activeReceipt.device.imei)}`}
                className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100"
              >
                ตรวจสอบประกัน IMEI นี้
              </Link>
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={async () => {
                  setIsDownloadingPdf(true);
                  try {
                    const blob = await getSaleReceiptPdfApi(activeReceipt.id);
                    openPdfBlobInNewTab(blob, `${activeReceipt.saleNo}.pdf`);
                  } finally {
                    setIsDownloadingPdf(false);
                  }
                }}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                พิมพ์ใบเสร็จ
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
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
