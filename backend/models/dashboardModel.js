import { query, queryOne } from '../config/database.js';

export async function getDashboardSummaryMetrics({ branchId, today, dateFrom, dateTo }) {
  const branchClause = branchId ? 'AND branch_id = ?' : '';
  const branchParams = branchId ? [branchId] : [];

  const [
    todaySales,
    periodSales,
    periodProfit,
    todayPurchases,
    todayCollection,
    ornamentStock,
    bullionMetalStock,
    stoneStockVal,
    receivables,
    payables,
    pendingRepairs,
    karigarOutstanding,
    pendingHallmarks,
    pendingApprovals,
    lowStockCategories,
    salesByMetal,
    salesByCategory,
    branchPerformance,
    dailyTrend,
    recentOrnaments,
  ] = await Promise.all([
    queryOne(
      `SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS bills, COUNT(DISTINCT customer_id) AS customers
       FROM sales_invoices
       WHERE status != 'Cancelled' AND invoice_date = ? ${branchClause}`,
      [today, ...branchParams]
    ),
    queryOne(
      `SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS bills
       FROM sales_invoices
       WHERE status != 'Cancelled' AND invoice_date BETWEEN ? AND ? ${branchClause}`,
      [dateFrom, dateTo, ...branchParams]
    ),
    queryOne(
      `SELECT COALESCE(SUM(sii.gross_profit), 0) AS profit
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.status != 'Cancelled' AND si.invoice_date BETWEEN ? AND ? ${branchId ? 'AND si.branch_id = ?' : ''}`,
      [dateFrom, dateTo, ...branchParams]
    ),
    queryOne(
      `SELECT COALESCE(SUM(total_amount), 0) AS total
       FROM purchases
       WHERE purchase_date BETWEEN ? AND ? ${branchClause}`,
      [dateFrom, dateTo, ...branchParams]
    ),
    queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM payments
       WHERE payment_direction = 'In' AND payment_date = ? ${branchClause}`,
      [today, ...branchParams]
    ),
    query(
      `SELECT
         m.name AS metal_name,
         COUNT(o.id) AS piece_count,
         COALESCE(SUM(o.net_weight), 0) AS net_weight,
         COALESCE(SUM(o.fine_weight), 0) AS fine_weight,
         COALESCE(SUM(o.selling_price), 0) AS market_value,
         COALESCE(SUM(o.total_cost), 0) AS cost_value
       FROM ornaments o
       JOIN metals m ON m.id = o.metal_id
       WHERE o.status IN ('Available', 'Reserved', 'Hallmarking') ${branchId ? 'AND o.branch_id = ?' : ''}
       GROUP BY m.id, m.name`,
      branchParams
    ),
    query(
      `SELECT m.name AS metal_name, COALESCE(SUM(mi.gross_weight), 0) AS gross_weight, COALESCE(SUM(mi.fine_weight), 0) AS fine_weight, COALESCE(SUM(mi.gross_weight * COALESCE(mi.avg_cost_per_gm, 0)), 0) AS cost_value
       FROM metal_inventory mi
       JOIN metals m ON m.id = mi.metal_id
       WHERE 1=1 ${branchId ? 'AND mi.branch_id = ?' : ''}
       GROUP BY m.id, m.name`,
      branchParams
    ),
    queryOne(
      `SELECT COALESCE(SUM(total_value), 0) AS total_value, COALESCE(SUM(weight_ct), 0) AS total_ct
       FROM stone_inventory
       WHERE 1=1 ${branchId ? 'AND branch_id = ?' : ''}`,
      branchParams
    ),
    queryOne('SELECT COALESCE(SUM(outstanding_balance), 0) AS total FROM customers'),
    queryOne('SELECT COALESCE(SUM(payable_balance), 0) AS total FROM suppliers'),
    queryOne(
      `SELECT COUNT(*) AS cnt FROM repairs WHERE status NOT IN ('Delivered', 'Cancelled') ${branchClause}`,
      branchParams
    ),
    queryOne(
      'SELECT COALESCE(SUM(metal_outstanding_gm), 0) AS metal_gm, COALESCE(SUM(cash_outstanding), 0) AS cash FROM karigars'
    ),
    queryOne("SELECT COUNT(*) AS cnt FROM hallmark_items WHERE verification_status = 'Pending'"),
    queryOne("SELECT COUNT(*) AS cnt FROM approval_requests WHERE status = 'Pending'"),
    query(
      `SELECT c.id, c.name, COUNT(o.id) AS available_count
       FROM categories c
       LEFT JOIN ornaments o ON o.category_id = c.id AND o.status = 'Available' ${branchId ? 'AND o.branch_id = ?' : ''}
       WHERE c.is_active = 1
       GROUP BY c.id, c.name
       HAVING COUNT(o.id) < 2`,
      branchParams
    ),
    query(
      `SELECT sii.metal_name AS name, COALESCE(SUM(sii.line_total), 0) AS value, COALESCE(SUM(sii.net_weight), 0) AS weight
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       WHERE si.status != 'Cancelled' ${branchId ? 'AND si.branch_id = ?' : ''}
       GROUP BY sii.metal_name`,
      branchParams
    ),
    query(
      `SELECT c.name, COALESCE(SUM(sii.line_total), 0) AS sales, COALESCE(SUM(sii.gross_profit), 0) AS profit
       FROM sales_invoice_items sii
       JOIN sales_invoices si ON si.id = sii.invoice_id
       JOIN ornaments o ON o.id = sii.ornament_id
       JOIN categories c ON c.id = o.category_id
       WHERE si.status != 'Cancelled' ${branchId ? 'AND si.branch_id = ?' : ''}
       GROUP BY c.id, c.name`,
      branchParams
    ),
    query(
      `SELECT b.id, b.name, b.city,
         COALESCE((SELECT SUM(total_amount) FROM sales_invoices si WHERE si.branch_id = b.id AND si.status != 'Cancelled'), 0) AS sales,
         COALESCE((SELECT COUNT(*) FROM ornaments o WHERE o.branch_id = b.id AND o.status = 'Available'), 0) AS available_pieces,
         COALESCE((SELECT SUM(selling_price) FROM ornaments o WHERE o.branch_id = b.id AND o.status = 'Available'), 0) AS stock_value
       FROM branches b
       WHERE b.is_active = 1`
    ),
    query(
      `SELECT invoice_date AS date, COALESCE(SUM(total_amount), 0) AS sales, COUNT(*) AS bills
       FROM sales_invoices
       WHERE status != 'Cancelled' ${branchClause}
       GROUP BY invoice_date
       ORDER BY invoice_date ASC
       LIMIT 14`,
      branchParams
    ),
    query(
      `SELECT o.id, o.ornament_code, o.name, o.net_weight, o.selling_price, o.status, o.created_at,
              c.name AS category_name, p.code AS purity_code,
              (SELECT file_path FROM ornament_images oi WHERE oi.ornament_id = o.id ORDER BY oi.is_primary DESC, oi.sort_order ASC LIMIT 1) AS image_url
       FROM ornaments o
       JOIN categories c ON c.id = o.category_id
       JOIN purities p ON p.id = o.purity_id
       WHERE 1=1 ${branchId ? 'AND o.branch_id = ?' : ''}
       ORDER BY o.id DESC
       LIMIT 6`,
      branchParams
    ),
  ]);

  return {
    todaySales,
    periodSales,
    periodProfit,
    todayPurchases,
    todayCollection,
    ornamentStock,
    bullionMetalStock,
    stoneStockVal,
    receivables,
    payables,
    pendingRepairs,
    karigarOutstanding,
    pendingHallmarks,
    pendingApprovals,
    lowStockCategories,
    salesByMetal,
    salesByCategory,
    branchPerformance,
    dailyTrend,
    recentOrnaments,
  };
}
