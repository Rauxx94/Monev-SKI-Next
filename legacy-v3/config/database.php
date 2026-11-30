<?php
declare(strict_types=1);

if (!defined('DB_HOST')) define('DB_HOST', '127.0.0.1');
if (!defined('DB_PORT')) define('DB_PORT', '3306');
if (!defined('DB_NAME')) define('DB_NAME', 'monev_ski');
if (!defined('DB_USER')) define('DB_USER', 'root');
if (!defined('DB_PASS')) define('DB_PASS', '');

function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_TIMEOUT            => 3,
        ];

        // Daftar target fallback koneksi lokal XAMPP (127.0.0.1 dan localhost)
        $targets = [
            ['host' => DB_HOST, 'port' => DB_PORT],
            ['host' => '127.0.0.1', 'port' => '3306'],
            ['host' => 'localhost', 'port' => '3306'],
            ['host' => '127.0.0.1', 'port' => '3307'],
            ['host' => 'localhost', 'port' => '3307'],
        ];

        $lastException = null;
        $attempted = [];

        foreach ($targets as $t) {
            $key = $t['host'] . ':' . $t['port'];
            if (isset($attempted[$key])) continue;
            $attempted[$key] = true;

            try {
                $dsn = "mysql:host=" . $t['host'] . ";port=" . $t['port'] . ";dbname=" . DB_NAME . ";charset=utf8mb4";
                $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
                break;
            } catch (PDOException $e) {
                $lastException = $e;
            }
        }

        if ($pdo === null) {
            http_response_code(500);
            $errMsg = $lastException ? $lastException->getMessage() : 'Gagal menghubungi server database.';

            // Format respons jika request bertipe AJAX/JSON
            $isAjax = (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest')
                   || (!empty($_SERVER['HTTP_ACCEPT']) && strpos($_SERVER['HTTP_ACCEPT'], 'application/json') !== false)
                   || isset($_GET['action']) || isset($_POST['action']);

            if ($isAjax) {
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode([
                    'success' => false,
                    'message' => 'Koneksi database terputus. Pastikan service MySQL di XAMPP Control Panel dalam kondisi START (Aktif). Detail: ' . $errMsg
                ]);
                exit;
            }

            die("
            <div style='font-family:sans-serif;max-width:600px;margin:50px auto;padding:24px;background:#fff5f5;border:1px solid #feb2b2;border-radius:12px;color:#9b2c2c'>
                <h3 style='margin-top:0;color:#c53030'>⚠️ Koneksi Database Gagal</h3>
                <p>Aplikasi Monev SKI tidak dapat terhubung ke server database MySQL/MariaDB.</p>
                <p style='background:#fff;padding:10px 14px;border-radius:8px;font-family:monospace;font-size:12.5px;color:#742a2a;border:1px solid #fed7d7'><strong>Detail Error:</strong> " . htmlspecialchars($errMsg) . "</p>
                <h4 style='margin-bottom:6px'>Langkah Perbaikan:</h4>
                <ol style='padding-left:20px;line-height:1.6'>
                    <li>Buka <strong>XAMPP Control Panel</strong> di komputer Anda.</li>
                    <li>Pastikan tombol di sebelah modul <strong>MySQL</strong> sudah diklik <strong>Start</strong> (kotak status latar belakang hijau).</li>
                    <li>Pastikan database dengan nama <code>" . htmlspecialchars(DB_NAME) . "</code> sudah ada di <a href='http://localhost/phpmyadmin' target='_blank' style='color:#c53030;font-weight:700'>phpMyAdmin</a>.</li>
                </ol>
            </div>
            ");
        }
    }
    return $pdo;
}