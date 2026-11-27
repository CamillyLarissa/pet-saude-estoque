"""Browser smoke test. Requires a local driver and homologation credentials.

Set E2E_DRIVER_PATH, E2E_EMAIL and E2E_PASSWORD, then run this file while
the Vite server is available at E2E_URL (default http://127.0.0.1:5173/pet-saude-estoque/).
"""

import os
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.service import Service as ChromeService
from selenium.webdriver.common.by import By
from selenium.webdriver.edge.service import Service as EdgeService
from selenium.webdriver.firefox.service import Service as FirefoxService
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


driver_path = Path(os.environ["E2E_DRIVER_PATH"])
email = os.environ["E2E_EMAIL"]
password = os.environ["E2E_PASSWORD"]
url = os.environ.get("E2E_URL", "http://127.0.0.1:5173/pet-saude-estoque/")

if not driver_path.is_file():
    raise FileNotFoundError(f"Driver não encontrado: {driver_path}")

if driver_path.name.lower() == "chromedriver.exe":
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    browser = webdriver.Chrome(service=ChromeService(str(driver_path)), options=options)
elif driver_path.name.lower() == "msedgedriver.exe":
    options = webdriver.EdgeOptions()
    options.add_argument("--headless=new")
    browser = webdriver.Edge(service=EdgeService(str(driver_path)), options=options)
elif driver_path.name.lower() == "geckodriver.exe":
    options = webdriver.FirefoxOptions()
    options.add_argument("-headless")
    browser = webdriver.Firefox(service=FirefoxService(str(driver_path)), options=options)
else:
    raise ValueError("Use chromedriver.exe, msedgedriver.exe ou geckodriver.exe")

try:
    wait = WebDriverWait(browser, 20)
    for width, height in [(1440, 900), (768, 900), (390, 844), (320, 700)]:
        browser.set_window_size(width, height)
        if browser.capabilities["browserName"].lower() in ("chrome", "microsoftedge"):
            browser.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {
                "width": width, "height": height, "deviceScaleFactor": 1,
                "mobile": width <= 760,
            })
        browser.get(url)
        wait.until(lambda d: d.find_elements(By.ID, "login-email") or
                   d.find_elements(By.CSS_SELECTOR, ".heading h1"))
        if browser.find_elements(By.ID, "login-email"):
            login = wait.until(EC.visibility_of_element_located((By.ID, "login-email")))
            login.send_keys(email)
            browser.find_element(By.ID, "login-password").send_keys(password)
            browser.find_element(By.CSS_SELECTOR, "button[type=submit]").click()
        wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".heading h1")))
        wait.until(lambda d: d.find_element(By.CSS_SELECTOR, ".content").get_attribute("aria-busy") == "false")
        header_fits = browser.execute_script("""
            const controls = [...document.querySelectorAll(
                '.menu-toggle, .header-register > summary, .notification-bell, .header-search'
            )].filter(el => el.getClientRects().length);
            const rects = controls.map(el => el.getBoundingClientRect());
            return rects.every((a, i) => a.left >= 0 && a.right <= innerWidth &&
                rects.every((b, j) => i === j || a.right <= b.left ||
                    a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)) &&
                controls.every(el => el.matches('.notification-bell') ||
                    el.scrollWidth <= el.clientWidth + 1);
        """)
        assert header_fits, f"Controles do cabeçalho sobrepostos ou cortados em {width}px"
        heading = browser.find_element(By.CSS_SELECTOR, ".heading h1").text
        assert heading, f"Título ausente em {width}px"
        if width in (390, 1440) and os.environ.get("E2E_SCREENSHOT_DIR"):
            destination = Path(os.environ["E2E_SCREENSHOT_DIR"])
            destination.mkdir(parents=True, exist_ok=True)
            browser.save_screenshot(str(destination / f"dashboard-{width}.png"))
        viewport = browser.execute_script("return window.innerWidth")
        assert browser.execute_script(
            "return document.documentElement.scrollWidth <= window.innerWidth + 2"
        ), f"Rolagem horizontal em {width}px"
        if viewport <= 760:
            nav = browser.find_element(By.CSS_SELECTOR, ".bottom-nav")
            assert nav.is_displayed(), f"Navegação mobile ausente em {width}px"
            nav.find_element(By.XPATH, ".//button[.//span[normalize-space()='Insumos']]").click()
            wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".heading h1"), "Materiais"))
            nav.find_element(By.XPATH, ".//button[.//span[normalize-space()='Mais']]").click()
            menu = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".sidebar.open")))
            menu.find_element(By.XPATH, ".//button[@title='Relatórios']").click()
            wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".heading h1"), "Relatórios"))
        else:
            sidebar = browser.find_element(By.CSS_SELECTOR, ".sidebar")
            assert sidebar.is_displayed(), f"Sidebar ausente em {width}px"
            sidebar.find_element(By.XPATH, ".//button[@title='Insumos']").click()
            wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".heading h1"), "Materiais"))
            sidebar.find_element(By.XPATH, ".//button[@title='Reposições']").click()
            wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".heading h1"), "Reposições"))
        assert browser.execute_script(
            "return document.documentElement.scrollWidth <= window.innerWidth + 2"
        ), f"Rolagem horizontal após navegação em {width}px"
        print(f"PASSOU {width}x{height} (viewport {viewport}px): login, título, navegação e largura")

    browser.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {
        "width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False,
    })
    browser.get(url)
    wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".heading h1")))
    browser.find_element(By.CSS_SELECTOR, ".sidebar .nav[title='Início']").click()
    wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".heading h1"), "Visão geral"))
    wait.until(lambda d: d.find_element(By.CSS_SELECTOR, ".content").get_attribute("aria-busy") == "false")
    wait.until(EC.element_to_be_clickable((By.XPATH,
        "//button[.//strong[normalize-space()='Registrar entrada']]"))).click()
    try:
        dialog = WebDriverWait(browser, 5).until(
            EC.visibility_of_element_located((By.CSS_SELECTOR, "dialog.modal[open]")))
    except Exception:
        print("MOVIMENTO_DIAGNOSTICO", browser.find_element(By.CSS_SELECTOR, ".heading h1").text,
              [e.text for e in browser.find_elements(By.CSS_SELECTOR, ".notice, .toast, .empty")])
        raise
    dialog.find_element(By.CSS_SELECTOR, "button[role='combobox']").click()
    wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".select-picker-menu")))
    browser.find_element(By.XPATH,
        "//*[@role='option'][contains(normalize-space(), 'Atadura de crepe')]").click()
    quantity = dialog.find_element(By.CSS_SELECTOR, "input[type='number']")
    quantity.clear()
    quantity.send_keys("1")
    dialog.find_element(By.XPATH, ".//button[normalize-space()='Confirmar entrada']").click()
    confirmation = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".action-dialog[open]")))
    confirmation.find_element(By.XPATH, ".//button[normalize-space()='Sim, registrar entrada']").click()
    wait.until(EC.invisibility_of_element_located((By.CSS_SELECTOR, "dialog.modal[open]")))
    feedback = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".action-dialog.success[open]")))
    feedback.find_element(By.XPATH, ".//button[normalize-space()='Entendi']").click()
    print("PASSOU: entrada de 1 unidade em material de homologação")

    wait.until(lambda d: d.find_element(By.CSS_SELECTOR, ".content").get_attribute("aria-busy") == "false")
    wait.until(EC.element_to_be_clickable((By.XPATH,
        "//button[.//strong[normalize-space()='Registrar saída']]"))).click()
    dialog = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, "dialog.modal[open]")))
    dialog.find_element(By.CSS_SELECTOR, "button[role='combobox']").click()
    wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".select-picker-menu")))
    browser.find_element(By.XPATH,
        "//*[@role='option'][contains(normalize-space(), 'Atadura de crepe')]").click()
    quantity = dialog.find_element(By.CSS_SELECTOR, "input[type='number']")
    quantity.clear()
    quantity.send_keys("2" if os.environ.get("E2E_COMPENSATE_PREVIOUS_ENTRY") == "1" else "1")
    dialog.find_element(By.XPATH, ".//button[normalize-space()='Confirmar saída']").click()
    confirmation = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".action-dialog[open]")))
    confirmation.find_element(By.XPATH, ".//button[normalize-space()='Sim, registrar saída']").click()
    wait.until(EC.invisibility_of_element_located((By.CSS_SELECTOR, "dialog.modal[open]")))
    feedback = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".action-dialog.success[open]")))
    feedback.find_element(By.XPATH, ".//button[normalize-space()='Entendi']").click()
    print("PASSOU: saída de material de homologação e retorno do saldo")

    browser.find_element(By.CSS_SELECTOR, ".sidebar-signout").click()
    confirmation = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".action-dialog[open]")))
    confirmation.find_element(By.XPATH, ".//button[normalize-space()='Sim, sair da conta']").click()
    wait.until(EC.visibility_of_element_located((By.ID, "login-email")))
    print("PASSOU: saída da conta e retorno ao login")
finally:
    browser.quit()
