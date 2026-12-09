<?php
// Spinning Top: order status emails (Phase 5).
// Supabase calls this when an order is placed or its status changes.
// Settings (SMTP password, shared secret) live OUTSIDE public_html in
// /home/<cpanel-user>/order-mail-config.php, never in the site files.

header('Content-Type: application/json');

function done($code, $msg) {
  http_response_code($code);
  echo json_encode(['ok' => $code === 200, 'message' => $msg]);
  exit;
}

$configFile = dirname(__DIR__, 2) . '/order-mail-config.php';
if (!is_file($configFile)) done(500, 'Config missing');
$config = require $configFile;
require __DIR__ . '/_push.php'; // team push notifications (skipped if not set up)

if ($_SERVER['REQUEST_METHOD'] !== 'POST') done(405, 'POST only');
$given = $_SERVER['HTTP_X_ORDER_MAIL_SECRET'] ?? '';
if (!hash_equals((string) $config['secret'], (string) $given)) done(403, 'Forbidden');

$o = json_decode(file_get_contents('php://input'), true);

// ── Admin alerts: morning summary + reminders (supabase/admin-alerts.sql) ──
if (is_array($o) && in_array($o['type'] ?? '', ['summary', 'reminder'], true)) {
  $site = 'https://www.spinningtop.ng';
  $h = function ($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); };
  $naira = function ($n) { return '&#8358;' . number_format((int) $n); };
  $admins = array_filter(array_map('trim', explode(',', (string) ($config['admin_email'] ?? ''))), function ($a) {
    return filter_var($a, FILTER_VALIDATE_EMAIL);
  });
  if (!$admins) done(200, 'No admin email set');
  $section = function ($title) {
    return '<p style="margin:22px 0 8px;font-size:12px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:#0000FE;">' . $title . '</p>';
  };
  $row = function ($k, $v, $strong = false) {
    return '<tr><td style="padding:7px 0;border-bottom:1px solid #f0f0f0;font-size:14px;color:#555;">' . $k .
      '</td><td align="right" style="padding:7px 0;border-bottom:1px solid #f0f0f0;font-size:14px;color:#111;' . ($strong ? 'font-weight:bold;' : '') . '">' . $v . '</td></tr>';
  };
  $table = function ($rows) { return '<table cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 4px;">' . $rows . '</table>'; };
  $ago = function ($hrs) {
    $hrs = (int) $hrs;
    if ($hrs < 24) return $hrs . ' hour' . ($hrs === 1 ? '' : 's') . ' ago';
    $d = intdiv($hrs, 24);
    return $d . ' day' . ($d === 1 ? '' : 's') . ' ago';
  };
  $sendAll = function ($subject, $html, $text) use ($config, $admins) {
    $ok = false;
    foreach ($admins as $admin) {
      try { smtp_send($config, $admin, $subject, $html, $text); $ok = true; }
      catch (Exception $e) { error_log('order-mail alerts: ' . $e->getMessage()); }
    }
    done($ok ? 200 : 502, $ok ? 'Sent' : 'Send failed');
  };

  if ($o['type'] === 'summary') {
    $s = $o['sales'] ?? [];
    $w = $o['waiting'] ?? [];
    $day = (string) ($o['day'] ?? 'Yesterday');

    $inner = $section('Sales yesterday') . $table(
      $row('Total sales', $naira($s['total'] ?? 0), true) .
      $row('Online', $naira($s['online'] ?? 0)) .
      $row('Walk-in (front desk)', $naira($s['walkin'] ?? 0)) .
      $row('Paid orders', (int) ($s['count'] ?? 0)) .
      $row('Orders placed', (int) ($s['placed'] ?? 0)) .
      $row('Service bookings received', (int) ($s['bookings'] ?? 0)));

    $list = function ($items, $withAmount) use ($h, $naira, $row) {
      $r = '';
      foreach ((array) $items as $i) {
        $r .= $row($h($i['name'] ?? ''), (int) ($i['qty'] ?? 0) . ($withAmount ? ' &middot; ' . $naira($i['amount'] ?? 0) : ''));
      }
      return $r;
    };
    if (!empty($o['products'])) $inner .= $section('Best-selling products') . $table($list($o['products'], true));
    if (!empty($o['services'])) $inner .= $section('Most booked services') . $table($list($o['services'], false));

    $wait = [
      ['Orders not started yet', (int) ($w['orders'] ?? 0), '/admin/orders/'],
      ['Bookings not attended to', (int) ($w['bookings'] ?? 0), '/admin/orders/?view=bookings'],
      ['Unpaid orders', (int) ($w['unpaid'] ?? 0), '/admin/', $naira($w['unpaidAmount'] ?? 0)],
      ['New Academy enquiries', (int) ($w['enquiries'] ?? 0), '/admin/academy/'],
      ['New job applications', (int) ($w['applications'] ?? 0), '/admin/careers/'],
      ['Reviews waiting for approval', (int) ($w['reviews'] ?? 0), '/admin/reviews/'],
    ];
    $wRows = '';
    $wText = '';
    $total = 0;
    foreach ($wait as $x) {
      $total += $x[1];
      $label = $x[1] > 0
        ? '<a href="' . $site . $x[2] . '" style="color:#111;text-decoration:none;">' . $x[0] . ' &rsaquo;</a>'
        : '<span style="color:#999;">' . $x[0] . '</span>';
      $val = $x[1] > 0
        ? '<span style="display:inline-block;min-width:22px;padding:2px 8px;border-radius:999px;background:#fff4e6;color:#b45309;font-weight:bold;text-align:center;">' . $x[1] . '</span>' . (isset($x[3]) ? ' ' . $x[3] : '')
        : '<span style="color:#999;">0</span>';
      $wRows .= $row($label, $val);
      $wText .= $x[0] . ': ' . $x[1] . (isset($x[3]) ? ' (' . html_entity_decode($x[3]) . ')' : '') . "\n";
    }
    $inner .= $section('Still waiting') . $table($wRows);
    if ($total === 0) $inner .= '<p style="margin:10px 0 0;font-size:14px;color:#047857;">All caught up &mdash; nothing is waiting.</p>';
    $inner .= '<div style="height:18px"></div>';

    $html = mail_shell($site, 'Good morning &#9728;&#65039;', 'Daily summary for ' . $h($day), $inner, [[$site . '/admin/', 'Open the dashboard', '#0000FE']], false);
    $text = "Daily summary for $day\n\nSales yesterday: " . html_entity_decode($naira($s['total'] ?? 0)) .
      ' (online ' . html_entity_decode($naira($s['online'] ?? 0)) . ', walk-in ' . html_entity_decode($naira($s['walkin'] ?? 0)) . ")\n\nStill waiting:\n" . $wText .
      "\nOpen the dashboard: $site/admin/";
    $sendAll('Daily summary: ' . html_entity_decode($naira($s['total'] ?? 0)) . ' sales' . ($total ? " · $total waiting" : '') . " ($day)", $html, $text);
  }

  // Reminder: things nobody has opened / moved on.
  $orders = (array) ($o['orders'] ?? []);
  $bookings = (array) ($o['bookings'] ?? []);
  $enquiries = (array) ($o['enquiries'] ?? []);
  $count = count($orders) + count($bookings) + count($enquiries);
  if ($count === 0) done(200, 'Nothing to remind');

  $item = function ($href, $title, $sub, $age) use ($h) {
    return '<tr><td style="padding:10px 0;border-bottom:1px solid #f0f0f0;"><a href="' . $href . '" style="font-size:14px;font-weight:bold;color:#0000FE;text-decoration:none;">' . $title .
      '</a><div style="margin-top:2px;font-size:13px;color:#666;">' . $sub . '</div></td><td align="right" style="padding:10px 0;border-bottom:1px solid #f0f0f0;font-size:12px;color:#b45309;white-space:nowrap;vertical-align:top;">' . $age . '</td></tr>';
  };
  $inner = '';
  $text = '';
  if ($orders) {
    $r = '';
    foreach ($orders as $x) {
      $id = rawurlencode($x['id']);
      $r .= $item($site . "/admin/orders/?q=$id&open=$id", $h($x['id']) . ' &middot; ' . $h($x['name'] ?: 'Customer'),
        $naira($x['total'] ?? 0) . ' &middot; ' . $h($x['channel'] ?? '') . ' &middot; ' . (!empty($x['paid']) ? 'Paid' : 'Not paid yet'), $ago($x['hours'] ?? 0));
      $text .= "Order {$x['id']} - {$x['name']} - " . $ago($x['hours'] ?? 0) . "\n";
    }
    $inner .= $section('Orders not started (' . count($orders) . ')') . $table($r);
  }
  if ($bookings) {
    $r = '';
    foreach ($bookings as $x) {
      $id = rawurlencode($x['id']);
      $r .= $item($site . "/admin/orders/?view=bookings&q=$id&open=$id", $h($x['id']) . ' &middot; ' . $h($x['name'] ?: 'Customer'), $h($x['services'] ?? ''), $ago($x['hours'] ?? 0));
      $text .= "Booking {$x['id']} - {$x['name']} - " . $ago($x['hours'] ?? 0) . "\n";
    }
    $inner .= $section('Bookings not attended to (' . count($bookings) . ')') . $table($r);
  }
  if ($enquiries) {
    $r = '';
    foreach ($enquiries as $x) {
      $r .= $item($site . '/admin/academy/', $h($x['name'] ?? ''), $h($x['course'] ?? ''), $ago($x['hours'] ?? 0));
      $text .= "Academy enquiry - {$x['name']} - " . $ago($x['hours'] ?? 0) . "\n";
    }
    $inner .= $section('Academy enquiries (' . count($enquiries) . ')') . $table($r);
  }
  $inner .= '<p style="margin:16px 0 18px;font-size:13px;color:#777;">Open each one and update its status. You won&rsquo;t be reminded about these again.</p>';

  $title = $count === 1 ? '1 item needs attention' : "$count items need attention";
  push_notify_team($config, $title, 'Waiting more than ' . (int) ($o['hours'] ?? 2) . ' hours. Tap to open.', $site . '/admin/', 'reminder-' . ($o['id'] ?? ''));
  $html = mail_shell($site, $title, 'Waiting more than ' . (int) ($o['hours'] ?? 2) . ' hours without being started.', $inner, [[$site . '/admin/', 'Open the admin', '#0000FE']], false);
  $sendAll('Reminder: ' . $title, $html, $title . "\n\n" . $text . "\nOpen the admin: $site/admin/");
}
if (!is_array($o) || empty($o['id']) || empty($o['status'])) done(400, 'Bad payload');
$to = filter_var($o['email'] ?? '', FILTER_VALIDATE_EMAIL);
if (!$to) done(400, 'No valid email');

$site = 'https://www.spinningtop.ng';
$h = function ($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); };
$naira = function ($n) { return '&#8358;' . number_format((int) $n); };
$name = trim(explode(' ', trim($o['customer_name'] ?? ''))[0] ?? '');
$hello = $name !== '' ? 'Hi ' . $h($name) . ',' : 'Hello,';
$id = $h($o['id']);

// ── Careers: CV sent from /careers (supabase/careers-emails.sql) ───────────
if (($o['type'] ?? '') === 'application') {
  $dept = trim($o['department'] ?? '');
  push_notify_team($config, 'New job application',
    trim(($o['customer_name'] ?? '') . ($dept !== '' ? ' · ' . $dept : '')),
    $site . '/admin/careers/', 'application-' . $o['id']);

  $aRow = function ($k, $v) {
    return '<tr><td style="padding:6px 12px 6px 0;font-size:14px;color:#777;white-space:nowrap;vertical-align:top;">' . $k .
      '</td><td style="padding:6px 0;font-size:14px;color:#111;">' . $v . '</td></tr>';
  };

  // 1) Alert to the business.
  if (!empty($config['admin_email'])) {
    $digits = preg_replace('/\D/', '', $o['phone'] ?? '');
    if (strpos($digits, '0') === 0) $digits = '234' . substr($digits, 1);
    $details = '<table cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;">' .
      $aRow('Name', $h($o['customer_name'] ?? '')) .
      $aRow('Phone', $h($o['phone'] ?? '')) .
      $aRow('Email', '<a href="mailto:' . $h($to) . '" style="color:#0000FE;">' . $h($to) . '</a>') .
      $aRow('Department', $h($dept !== '' ? $dept : '—')) .
      $aRow('Experience', $h(trim($o['experience'] ?? '') !== '' ? $o['experience'] : '—')) .
      (trim($o['address'] ?? '') !== '' ? $aRow('Home address', nl2br($h($o['address']))) : '') .
      $aRow('CV', !empty($o['has_cv']) ? 'Attached — download it in Admin → Careers' : 'Not uploaded') . '</table>';
    $buttons = [[$site . '/admin/careers/', 'Open in admin & download CV', '#111']];
    if ($digits !== '') $buttons[] = ['https://wa.me/' . $digits, 'WhatsApp applicant', '#25D366'];
    $subject = 'New job application: ' . ($o['customer_name'] ?? '') . ($dept !== '' ? " ($dept)" : '');
    $aHtml = mail_shell($site, 'New job application', 'Sent from the Careers page on the website.', $details, $buttons, false);
    $aText = "New job application\nName: {$o['customer_name']}\nPhone: {$o['phone']}\nEmail: $to\nDepartment: $dept\n" .
      'Experience: ' . ($o['experience'] ?? '') . "\n\nOpen in admin & download the CV: $site/admin/careers/";
    foreach (array_filter(array_map('trim', explode(',', $config['admin_email']))) as $admin) {
      if (!filter_var($admin, FILTER_VALIDATE_EMAIL)) continue;
      try { smtp_send($config, $admin, $subject, $aHtml, $aText); }
      catch (Exception $e) { error_log('order-mail application admin: ' . $e->getMessage()); }
    }
  }

  // 2) Confirmation to the applicant.
  $intro = "Thank you for your interest in working with Spinning Top. We've received your application" .
    ($dept !== '' ? ' for <b>' . $h($dept) . '</b>' : '') . ' and our team will review your details and CV. ' .
    "If your experience matches an opening, we'll contact you by phone or email.";
  $cHtml = mail_shell($site, "We've received your application", 'Spinning Top Careers',
    '<p style="margin:0 0 12px;font-size:15px;color:#333;">' . $hello . '</p>' .
    '<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#333;">' . $intro . '</p>',
    [[$site . '/', 'Visit our website', '#111']], true);
  try {
    smtp_send($config, $to, "We've received your application", $cHtml, html_entity_decode(strip_tags($intro)) . "\n\nSpinning Top");
  } catch (Exception $e) {
    error_log('order-mail application: ' . $e->getMessage());
    done(502, 'Send failed');
  }
  done(200, 'Sent');
}

// ── Training Academy: enquiry sent from /academy (supabase/academy.sql) ────
if (($o['type'] ?? '') === 'academy') {
  $course = trim($o['course'] ?? '') !== '' ? trim($o['course']) : 'General enquiry';
  push_notify_team($config, 'New Academy enquiry',
    trim(($o['customer_name'] ?? '') . ' · ' . $course),
    $site . '/admin/academy/', 'academy-' . $o['id']);

  $aRow = function ($k, $v) {
    return '<tr><td style="padding:6px 12px 6px 0;font-size:14px;color:#777;white-space:nowrap;vertical-align:top;">' . $k .
      '</td><td style="padding:6px 0;font-size:14px;color:#111;">' . $v . '</td></tr>';
  };
  $intake = trim($o['next_intake'] ?? '');
  $fee = (int) ($o['fee'] ?? 0);
  $facts = $aRow('Course', '<b>' . $h($course) . '</b>') .
    ($fee > 0 ? $aRow('Fee', $naira($fee)) : '') .
    (trim($o['duration'] ?? '') !== '' ? $aRow('Duration', $h($o['duration'])) : '') .
    (trim($o['format'] ?? '') !== '' ? $aRow('Taught', $h($o['format'])) : '') .
    $aRow('Next intake', $h($intake !== '' ? $intake : 'Start any time'));

  // 1) Alert to the business.
  if (!empty($config['admin_email'])) {
    $digits = preg_replace('/\D/', '', $o['phone'] ?? '');
    if (strpos($digits, '0') === 0) $digits = '234' . substr($digits, 1);
    $details = '<table cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;">' .
      $aRow('Name', $h($o['customer_name'] ?? '')) .
      $aRow('Phone', $h($o['phone'] ?? '')) .
      $aRow('Email', '<a href="mailto:' . $h($to) . '" style="color:#0000FE;">' . $h($to) . '</a>') .
      $facts .
      (trim($o['message'] ?? '') !== '' ? $aRow('Message', nl2br($h($o['message']))) : '') . '</table>';
    $buttons = [[$site . '/admin/academy/', 'Open in admin', '#111']];
    if ($digits !== '') $buttons[] = ['https://wa.me/' . $digits, 'WhatsApp them', '#25D366'];
    $subject = 'New Academy enquiry: ' . ($o['customer_name'] ?? '') . " ($course)";
    $aHtml = mail_shell($site, 'New Academy enquiry', 'Sent from the Training Academy page on the website.', $details, $buttons, false);
    $aText = "New Academy enquiry\nName: {$o['customer_name']}\nPhone: {$o['phone']}\nEmail: $to\nCourse: $course\n" .
      'Message: ' . ($o['message'] ?? '') . "\n\nOpen in admin: $site/admin/academy/";
    foreach (array_filter(array_map('trim', explode(',', $config['admin_email']))) as $admin) {
      if (!filter_var($admin, FILTER_VALIDATE_EMAIL)) continue;
      try { smtp_send($config, $admin, $subject, $aHtml, $aText); }
      catch (Exception $e) { error_log('order-mail academy admin: ' . $e->getMessage()); }
    }
  }

  // 2) Confirmation to the person who asked.
  $intro = "Thank you for your interest in the Spinning Top Training Academy. We've received your enquiry about <b>" . $h($course) .
    "</b> and our team will contact you soon with dates, payment and how to join.";
  $link = trim($o['link_url'] ?? '');
  $cButtons = [[$site . '/academy/', 'See all courses', '#111']];
  if (preg_match('#^https://#i', $link)) array_unshift($cButtons, [$link, 'Open the course link', '#0000FE']);
  $cHtml = mail_shell($site, "We've received your enquiry", 'Spinning Top Training Academy',
    '<p style="margin:0 0 12px;font-size:15px;color:#333;">' . $hello . '</p>' .
    '<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#333;">' . $intro . '</p>' .
    '<table cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;">' . $facts . '</table>',
    $cButtons, true);
  try {
    smtp_send($config, $to, "We've received your Academy enquiry", $cHtml,
      html_entity_decode(strip_tags($intro)) . "\n\nCourse: $course\n\nSpinning Top Training Academy");
  } catch (Exception $e) {
    error_log('order-mail academy: ' . $e->getMessage());
    done(502, 'Send failed');
  }
  done(200, 'Sent');
}

// ── Service bookings (Phase E) ─────────────────────────────────────────────
if (($o['type'] ?? '') === 'booking') {
  // Push to the team's devices first, so it goes out even if an email fails.
  if (($o['status'] ?? '') === 'New') {
    $svc = implode(', ', array_map('strval', (array) ($o['services'] ?? [])));
    push_notify_team($config, 'New booking ' . $o['id'],
      trim(($svc !== '' ? $svc : 'Service request') . ' · ' . ($o['customer_name'] ?? '')),
      $site . '/admin/orders/?view=bookings', 'booking-' . $o['id']);
  }

  $logi = ['pickup_delivery' => 'Pickup & delivery', 'drop_off' => 'Drop-off at our location', 'either' => 'Either is fine'];
  $logistics = $logi[$o['logistics'] ?? ''] ?? '';
  if (($o['logistics'] ?? '') === 'drop_off' && trim($o['outlet'] ?? '') !== '') $logistics = 'Drop-off at ' . trim($o['outlet']);
  $services = array_map('strval', (array) ($o['services'] ?? []));
  $servicesHtml = '<ul style="margin:0;padding-left:18px;">' .
    implode('', array_map(function ($s) use ($h) { return '<li style="margin:2px 0;">' . $h($s) . '</li>'; }, $services)) . '</ul>';

  $bMessages = [
    'New' => ["We've received your booking request $id",
      "Thanks for choosing Spinning Top. We've received your booking request <b>$id</b>. Our team will contact you shortly by phone or WhatsApp to confirm the details and give you a quote."],
    'Contacted' => ["We're on your booking $id",
      "We've reached out about your booking <b>$id</b>. If you missed our call or message, just reply to us on WhatsApp or call us."],
    'Quoted' => ["Your quote for booking $id",
      "We've prepared a quote for your booking <b>$id</b>. See the details below, and let us know on WhatsApp or by phone if you'd like to go ahead."],
    'Scheduled' => ["Your booking $id is scheduled",
      "Your booking <b>$id</b> has been scheduled. See the details below."],
    'In progress' => ["We're working on your booking $id",
      "Good news: work on your booking <b>$id</b> has started."],
    'Completed' => ["Your booking $id is complete",
      "Your booking <b>$id</b> has been completed. Thank you for choosing Spinning Top. We hope you're happy with the result!"],
    'Cancelled' => ["Your booking $id has been cancelled",
      "Your booking <b>$id</b> has been cancelled. If you didn't expect this or have any questions, just reply to our team on WhatsApp or call us."],
  ];
  if (!isset($bMessages[$o['status']])) done(200, 'No email for this status');
  [$bSubject, $bIntro] = $bMessages[$o['status']];

  // Phone notification to the customer (if they turned on updates — supabase/customer-push.sql).
  $bid = (string) $o['id'];
  $bPush = [
    'New' => ["Booking $bid received", "We'll call or WhatsApp you shortly to confirm the details."],
    'Contacted' => ["We've reached out about $bid", "Missed us? Reply on WhatsApp or give us a call."],
    'Quoted' => ["Your quote is ready", "Booking $bid: check your email for the details."],
    'Scheduled' => ["Booking $bid is scheduled", "Check your email for the date and details."],
    'In progress' => ["Work has started", "We're working on your booking $bid now."],
    'Completed' => ["Booking $bid is complete", "Thank you for choosing Spinning Top!"],
    'Cancelled' => ["Booking $bid cancelled", "Questions? Chat with us on WhatsApp."],
  ];
  if (isset($bPush[$o['status']])) {
    push_notify_customer($config, 'booking', $bid, $bPush[$o['status']][0], $bPush[$o['status']][1], $site . '/services/', 'cbooking-' . $bid);
  }

  $note = trim($o['note'] ?? '');
  $bNote = in_array($note, ['Booking request sent from the website', ''], true) ? '' :
    '<p style="margin:0 0 16px;padding:12px 14px;background:#f6f4ef;border-radius:8px;font-size:14px;color:#333;"><b>Note from us:</b> ' . nl2br($h($note)) . '</p>';

  $row = function ($k, $v) {
    return '<tr><td style="padding:6px 12px 6px 0;font-size:14px;color:#777;white-space:nowrap;vertical-align:top;">' . $k .
      '</td><td style="padding:6px 0;font-size:14px;color:#111;">' . $v . '</td></tr>';
  };
  $summary = '<table cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;border-top:1px solid #eee;">' .
    $row('Services', $servicesHtml) .
    $row('Pickup / drop-off', $h($logistics)) .
    $row('Area', $h($o['area'] ?? '')) .
    (trim($o['coupon_code'] ?? '') !== '' ? $row('Coupon', $h($o['coupon_code']) . (trim($o['coupon_label'] ?? '') !== '' ? ' &middot; ' . $h($o['coupon_label']) . ' (taken off your quote)' : '')) : '') . '</table>';

  $customerHtml = mail_shell($site, $h($bSubject), 'Booking status: <b style="color:#111;">' . $h($o['status']) . '</b>',
    '<p style="margin:0 0 12px;font-size:15px;color:#333;">' . $hello . '</p>' .
    '<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#333;">' . $bIntro . '</p>' . $bNote . $summary,
    [[$site . '/services/', 'View our services', '#111']], true);
  $customerText = strip_tags($bIntro) . ($note && $bNote ? "\n\nNote from us: $note" : '') . "\n\nServices: " . implode(', ', $services) . "\n\nSpinning Top";

  try {
    smtp_send($config, $to, html_entity_decode($bSubject), $customerHtml, html_entity_decode($customerText));
  } catch (Exception $e) {
    error_log('order-mail booking: ' . $e->getMessage());
    done(502, 'Send failed');
  }

  // New booking alert to the business.
  if ($o['status'] === 'New' && !empty($config['admin_email'])) {
    $digits = preg_replace('/\D/', '', $o['phone'] ?? '');
    if (strpos($digits, '0') === 0) $digits = '234' . substr($digits, 1);
    $custNote = trim($o['customer_note'] ?? '');
    $photos = (int) ($o['photo_count'] ?? 0);
    $details = '<table cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;">' .
      $row('Customer', $h($o['customer_name'] ?: '—')) .
      $row('Phone', $h($o['phone'] ?: '—')) .
      $row('Email', $h($o['email'])) .
      $row('Area', $h($o['area'] ?? '')) .
      $row('Services', $servicesHtml) .
      $row('Pickup / drop-off', $h($logistics)) .
      ($custNote !== '' ? $row('Customer note', nl2br($h($custNote))) : '') .
      (trim($o['coupon_code'] ?? '') !== '' ? $row('Coupon', $h($o['coupon_code']) . ' &middot; ' . $h($o['coupon_label'] ?? '') . ' &mdash; take this off the quote') : '') .
      $row('Photos', $photos ? "$photos attached (view in admin)" : 'None') . '</table>';
    $buttons = [[$site . '/admin/orders/?view=bookings', 'Open in admin', '#111']];
    if ($digits !== '') $buttons[] = ['https://wa.me/' . $digits, 'WhatsApp customer', '#25D366'];
    $aHtml = mail_shell($site, 'New booking request ' . $id, 'Sent from the booking form. Contact the customer to confirm and quote.', $details, $buttons, false);
    $aText = "New booking request {$o['id']}\nCustomer: {$o['customer_name']}\nPhone: {$o['phone']}\nEmail: {$o['email']}\nArea: {$o['area']}\n" .
      'Services: ' . implode(', ', $services) . "\n\nOpen in admin: $site/admin/orders/?view=bookings";
    foreach (array_filter(array_map('trim', explode(',', $config['admin_email']))) as $admin) {
      if (!filter_var($admin, FILTER_VALIDATE_EMAIL)) continue;
      try { smtp_send($config, $admin, 'New booking request ' . $o['id'], $aHtml, $aText); }
      catch (Exception $e) { error_log('order-mail booking admin: ' . $e->getMessage()); }
    }
  }
  done(200, 'Sent');
}
// ── Product orders ─────────────────────────────────────────────────────────

// New (paid) order → push to the team's devices first.
if (($o['status'] ?? '') === 'Received') {
  $pushTotal = (int) ($o['subtotal'] ?? 0) - (int) ($o['discount'] ?? 0) + (int) ($o['delivery_fee'] ?? 0);
  $pushPaid = ($o['payment_status'] ?? '') === 'paid';
  push_notify_team($config, ($pushPaid ? 'New paid order ' : 'New order ') . $o['id'] . ' · ' . html_entity_decode($naira($pushTotal)),
    trim(($o['customer_name'] ?? '') . ' · ' . (($o['fulfilment'] ?? '') === 'delivery' ? 'Delivery' : 'Pickup')),
    $site . '/admin/orders/', 'order-' . $o['id']);
}

$pickup = ($o['fulfilment'] ?? '') === 'pickup';
$where = $pickup
  ? 'our ' . $h($o['outlet'] ?: 'Spinning Top') . ' outlet'
  : $h($o['delivery_address'] ?: 'your address');

$paid = ($o['payment_status'] ?? '') === 'paid';
$messages = [
  'Received' => $paid
    ? ["Payment received for order $id",
       "Thanks for shopping with Spinning Top. We've received your order <b>$id</b> and your online payment. We'll confirm it shortly."]
    : ["We've received your order $id",
       "Thanks for shopping with Spinning Top. We've received your order <b>$id</b> and will confirm it shortly."],
  'Processing' => ["Your order $id is being prepared",
    "Good news: we've confirmed your order <b>$id</b> and our team is preparing it now."],
  'Ready for pickup' => ["Your order $id is ready for pickup",
    "Your order <b>$id</b> is ready. You can collect it at $where. Please bring your order number."],
  'Out for delivery' => ["Your order $id is on its way",
    "Your order <b>$id</b> is out for delivery to $where. Please keep your phone close; our rider may call you."],
  'Delivered' => ["Your order $id has been delivered",
    "Your order <b>$id</b> has been completed. Thank you for choosing Spinning Top. We hope you enjoy it!<br><br>" .
    "How did we do? It takes less than a minute to rate your products, and it helps other customers choose."],
  'Cancelled' => ["Your order $id has been cancelled",
    "Your order <b>$id</b> has been cancelled. If you didn't expect this or have any questions, just reply to our team on WhatsApp or call us."],
];
if (!isset($messages[$o['status']])) done(200, 'No email for this status');
[$subject, $intro] = $messages[$o['status']];

// Phone notification to the customer (if they turned on updates — supabase/customer-push.sql).
$oid = (string) $o['id'];
$oPush = [
  'Received' => $paid ? ["Payment received ✓", "Order $oid is confirmed. We'll start on it shortly."] : ["Order $oid received", "We'll confirm it shortly."],
  'Processing' => ["Order $oid is being prepared", "Our team is working on it now."],
  'Ready for pickup' => ["Ready for pickup 🎉", "Order $oid is ready at our " . ($o['outlet'] ?: 'Spinning Top') . " outlet. Bring your order number."],
  'Out for delivery' => ["Your order is on its way 🚚", "Order $oid is out for delivery. Keep your phone close."],
  'Delivered' => ["Delivered — how did we do? ⭐", "Tap to rate your products from order $oid."],
  'Cancelled' => ["Order $oid cancelled", "Questions? Chat with us on WhatsApp."],
];
if (isset($oPush[$o['status']])) {
  push_notify_customer($config, 'order', $oid, $oPush[$o['status']][0], $oPush[$o['status']][1],
    $o['status'] === 'Delivered' ? $site . '/account/reviews/' : $site . '/account/orders/?placed=' . rawurlencode($oid), 'corder-' . $oid);
}

$note = trim($o['note'] ?? '');
$skipNotes = ['Order placed on the website', 'Status changed', 'Payment received online', 'Payment received online. Order re-opened.', ''];
$noteHtml = in_array($note, $skipNotes, true) ? '' :
  '<p style="margin:0 0 16px;padding:12px 14px;background:#f6f4ef;border-radius:8px;font-size:14px;color:#333;"><b>Note from us:</b> ' . $h($note) . '</p>';

$rows = '';
foreach (($o['items'] ?? []) as $it) {
  $label = $h($it['name']) . (!empty($it['size']) ? ' <span style="color:#777;">(' . $h($it['size']) . ')</span>' : '');
  $rows .= '<tr><td style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#222;">' . $label .
    ' &times; ' . (int) $it['qty'] . '</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#222;white-space:nowrap;">' .
    $naira($it['unit_price'] * $it['qty']) . '</td></tr>';
}
// Delivery (fee per area) — the fee was set by the database at checkout.
$deliveryFee = (int) ($o['delivery_fee'] ?? 0);
$deliveryArea = trim($o['delivery_area'] ?? '');
// Coupon: comes off the items only, never the delivery fee.
$discount = (int) ($o['discount'] ?? 0);
$couponCode = trim($o['coupon_code'] ?? '');
$orderTotal = (int) ($o['subtotal'] ?? 0) - $discount + $deliveryFee;
if ($discount > 0) {
  $rows .= '<tr><td style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#047857;">Coupon ' . $h($couponCode) .
    '</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#047857;white-space:nowrap;">&minus;' .
    $naira($discount) . '</td></tr>';
}
if (($o['fulfilment'] ?? '') === 'delivery' && $deliveryArea !== '') {
  $rows .= '<tr><td style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#222;">Delivery' .
    ' &middot; ' . $h($deliveryArea) .
    '</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px;color:#222;white-space:nowrap;">' .
    $naira($deliveryFee) . '</td></tr>';
}
$rows .= '<tr><td style="padding:10px 0;font-size:15px;font-weight:bold;">Total</td><td align="right" style="padding:10px 0;font-size:15px;font-weight:bold;">' .
  $naira($orderTotal) . '</td></tr>';

$track = $site . '/account/orders/';
// Delivered: the main button asks for a review (My account → Pending Reviews).
$isDelivered = $o['status'] === 'Delivered';
$ctaHref = $isDelivered ? $site . '/account/reviews/' : $track;
$ctaLabel = $isDelivered ? 'Rate your products' : 'Track your order';
$html = <<<HTML
<!doctype html><html><body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 12px;"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td align="center" style="padding:28px 24px 12px;"><img src="$site/spinning-top-logo.jpg" width="150" alt="Spinning Top" style="display:block;border:0;width:150px;height:auto;"></td></tr>
<tr><td style="padding:8px 28px 4px;">
<h1 style="margin:0 0 6px;font-size:20px;color:#111;">{$h($subject)}</h1>
<p style="margin:0 0 16px;font-size:13px;color:#777;">Order status: <b style="color:#111;">{$h($o['status'])}</b></p>
<p style="margin:0 0 12px;font-size:15px;color:#333;">$hello</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#333;">$intro</p>
$noteHtml
<table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;">$rows</table>
<p style="margin:0 0 24px;" align="center"><a href="$ctaHref" style="display:inline-block;background:#111;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:999px;font-size:14px;font-weight:bold;">$ctaLabel</a></p>
</td></tr>
<tr><td style="padding:16px 28px 26px;border-top:1px solid #eee;font-size:12px;line-height:1.5;color:#888;" align="center">
Spinning Top &middot; <a href="$site" style="color:#888;">spinningtop.ng</a><br>This is an automatic message, please don't reply to this email.
</td></tr></table></td></tr></table></body></html>
HTML;

$text = strip_tags(str_replace(['<br>', '</p>', '</tr>'], ["\n", "\n\n", "\n"], $intro)) . "\n\n$ctaLabel: $ctaHref\n\nSpinning Top";

try {
  smtp_send($config, $to, html_entity_decode($subject), $html, html_entity_decode($text));
} catch (Exception $e) {
  error_log('order-mail: ' . $e->getMessage());
  done(502, 'Send failed');
}

// New order alert to the business (only when the order is first placed).
if ($o['status'] === 'Received' && !empty($config['admin_email'])) {
  $digits = preg_replace('/\D/', '', $o['phone'] ?? '');
  if (strpos($digits, '0') === 0) $digits = '234' . substr($digits, 1);
  $wa = $digits !== '' ? 'https://wa.me/' . $digits : '';
  $custNote = trim($o['customer_note'] ?? '');
  $line = function ($k, $v) use ($h) {
    return '<tr><td style="padding:4px 12px 4px 0;font-size:14px;color:#777;white-space:nowrap;vertical-align:top;">' . $k .
      '</td><td style="padding:4px 0;font-size:14px;color:#111;">' . $v . '</td></tr>';
  };
  $details = $line('Customer', $h($o['customer_name'] ?: '—')) .
    $line('Phone', $h($o['phone'] ?: '—')) .
    $line('Email', $h($o['email'])) .
    $line($pickup ? 'Pickup at' : 'Deliver to', $pickup ? $h($o['outlet'] ?: '—') : $h($o['delivery_address'] ?: '—') . ($deliveryArea !== '' ? ' (' . $h($deliveryArea) . ')' : '')) .
    (!$pickup && $deliveryArea !== '' ? $line('Delivery fee', $naira($deliveryFee)) : '') .
    ($discount > 0 ? $line('Coupon', $h($couponCode) . ' (&minus;' . $naira($discount) . ')') : '') .
    $line('Payment', ($o['payment_status'] ?? '') === 'paid' ? 'Paid' : (($o['payment_method'] ?? 'paystack') === 'paystack' ? 'Awaiting online payment' : ($pickup ? 'Pay at pickup' : 'Pay on delivery'))) .
    ($custNote !== '' ? $line('Customer note', $h($custNote)) : '');
  $btn = function ($href, $label, $bg) {
    return '<a href="' . $href . '" style="display:inline-block;margin:4px;background:' . $bg .
      ';color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:14px;font-weight:bold;">' . $label . '</a>';
  };
  $buttons = $btn($site . '/admin/orders/', 'Open in admin', '#111') . ($wa ? $btn($wa, 'WhatsApp customer', '#25D366') : '');
  $aSubject = 'New order ' . $o['id'] . ' - ' . html_entity_decode($naira($orderTotal));
  $aHtml = '<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;">' .
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;"><tr><td style="padding:26px 28px;">' .
    '<h1 style="margin:0 0 4px;font-size:20px;color:#111;">New order ' . $id . '</h1>' .
    '<p style="margin:0 0 16px;font-size:13px;color:#777;">Placed on the website. Confirm it in the admin.</p>' .
    '<table cellpadding="0" cellspacing="0" style="margin:0 0 16px;">' . $details . '</table>' .
    '<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">' . $rows . '</table>' .
    '<p align="center" style="margin:0;">' . $buttons . '</p>' .
    '</td></tr></table></body></html>';
  $aText = "New order {$o['id']}\nCustomer: {$o['customer_name']}\nPhone: {$o['phone']}\nEmail: {$o['email']}\n\n" .
    "Open in admin: $site/admin/orders/" . ($wa ? "\nWhatsApp: $wa" : '');
  foreach (array_filter(array_map('trim', explode(',', $config['admin_email']))) as $admin) {
    if (!filter_var($admin, FILTER_VALIDATE_EMAIL)) continue;
    try { smtp_send($config, $admin, $aSubject, $aHtml, $aText); }
    catch (Exception $e) { error_log('order-mail admin: ' . $e->getMessage()); }
  }
}
done(200, 'Sent');

// Branded email layout used by booking emails.
function mail_shell($site, $title, $subline, $inner, $buttons, $withLogo) {
  $btns = '';
  foreach ($buttons as [$href, $label, $bg]) {
    $btns .= '<a href="' . $href . '" style="display:inline-block;margin:4px;background:' . $bg .
      ';color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:14px;font-weight:bold;">' . $label . '</a>';
  }
  $logo = $withLogo
    ? '<tr><td align="center" style="padding:28px 24px 12px;"><img src="' . $site . '/spinning-top-logo.jpg" width="150" alt="Spinning Top" style="display:block;border:0;width:150px;height:auto;"></td></tr>'
    : '';
  $footer = $withLogo
    ? '<tr><td style="padding:16px 28px 26px;border-top:1px solid #eee;font-size:12px;line-height:1.5;color:#888;" align="center">Spinning Top &middot; <a href="' . $site . '" style="color:#888;">spinningtop.ng</a><br>This is an automatic message, please don\'t reply to this email.</td></tr>'
    : '';
  return '<!doctype html><html><body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;">' .
    '<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 12px;"><tr><td align="center">' .
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">' . $logo .
    '<tr><td style="padding:' . ($withLogo ? '8px' : '26px') . ' 28px 8px;">' .
    '<h1 style="margin:0 0 6px;font-size:20px;color:#111;">' . $title . '</h1>' .
    '<p style="margin:0 0 16px;font-size:13px;color:#777;">' . $subline . '</p>' . $inner .
    '<p align="center" style="margin:0 0 20px;">' . $btns . '</p></td></tr>' . $footer .
    '</table></td></tr></table></body></html>';
}

// Minimal SMTP client (SSL on port 465, AUTH LOGIN).
function smtp_send($c, $to, $subject, $html, $text) {
  $fp = @stream_socket_client('ssl://' . $c['smtp_host'] . ':' . $c['smtp_port'], $errno, $errstr, 20);
  if (!$fp) throw new Exception("Connect: $errstr");
  stream_set_timeout($fp, 20);
  $read = function () use ($fp) {
    $data = '';
    while (($line = fgets($fp, 515)) !== false) { $data .= $line; if (isset($line[3]) && $line[3] === ' ') break; }
    return $data;
  };
  $cmd = function ($line, $expect) use ($fp, $read) {
    if ($line !== null) fwrite($fp, $line . "\r\n");
    $res = $read();
    if ((int) substr($res, 0, 3) !== $expect) throw new Exception('SMTP: ' . trim($res));
  };
  $cmd(null, 220);
  $cmd('EHLO spinningtop.ng', 250);
  $cmd('AUTH LOGIN', 334);
  $cmd(base64_encode($c['smtp_user']), 334);
  $cmd(base64_encode($c['smtp_pass']), 235);
  $cmd('MAIL FROM:<' . $c['from_email'] . '>', 250);
  $cmd('RCPT TO:<' . $to . '>', 250);
  $cmd('DATA', 354);

  $b = 'b' . bin2hex(random_bytes(12));
  $enc = function ($s) { return '=?UTF-8?B?' . base64_encode($s) . '?='; };
  $msg = 'From: ' . $enc($c['from_name']) . ' <' . $c['from_email'] . ">\r\n" .
    "To: <$to>\r\n" .
    'Subject: ' . $enc($subject) . "\r\n" .
    'Date: ' . date('r') . "\r\n" .
    'Message-ID: <' . bin2hex(random_bytes(10)) . "@spinningtop.ng>\r\n" .
    "MIME-Version: 1.0\r\n" .
    "Content-Type: multipart/alternative; boundary=\"$b\"\r\n\r\n" .
    "--$b\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" .
    chunk_split(base64_encode($text)) .
    "--$b\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" .
    chunk_split(base64_encode($html)) .
    "--$b--\r\n";
  $cmd($msg . "\r\n.", 250);
  fwrite($fp, "QUIT\r\n");
  fclose($fp);
}
