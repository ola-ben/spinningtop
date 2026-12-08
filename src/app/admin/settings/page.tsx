import { ShopSwitch } from "@/components/admin/CatalogueForms";
import { Card, Field, PageHeader, SettingRow, Toggle, btn, inputClass } from "@/components/admin/ui";
import { LINK_HUB, PHONE_DISPLAY, SITE_DESCRIPTION, SITE_NAME, SOCIALS, WHATSAPP_NUMBER } from "@/lib/site";
import { getShopSettings } from "@/lib/shop-settings";
import { MaintenanceButton, StoreSwitch } from "@/components/admin/StoreSwitch";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { showProducts } = await getShopSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description="Store, business details, social links and search appearance."
        actions={
          <button type="button" className={btn.primary}>
            Save changes
          </button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card title="Business details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business name" className="sm:col-span-2">
                <input defaultValue={SITE_NAME} className={inputClass} />
              </Field>
              <Field label="Phone">
                <input defaultValue={PHONE_DISPLAY} className={inputClass} />
              </Field>
              <Field label="WhatsApp number" hint="International format, no +.">
                <input defaultValue={WHATSAPP_NUMBER} className={inputClass} />
              </Field>
              <Field label="Email">
                <input type="email" placeholder="Your email address" className={inputClass} />
              </Field>
              <Field label="Link hub">
                <input defaultValue={LINK_HUB} className={inputClass} />
              </Field>
            </div>
          </Card>

          <Card title="Social links">
            <div className="grid gap-4 sm:grid-cols-2">
              {SOCIALS.map((s) => (
                <Field key={s.id} label={s.label}>
                  <input defaultValue={s.href} className={inputClass} />
                </Field>
              ))}
            </div>
          </Card>

          <Card title="Search & sharing (SEO)">
            <div className="grid gap-4">
              <Field label="Site title">
                <input defaultValue={SITE_NAME} className={inputClass} />
              </Field>
              <Field label="Description" hint="About 150 characters. Shown in Google results.">
                <textarea rows={3} defaultValue={SITE_DESCRIPTION} className={inputClass} />
              </Field>
              <Field label="Website address">
                <input placeholder="https://spinningtop.ng" className={inputClass} />
              </Field>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card title="Store">
            <div className="divide-y divide-ink/10">
              <SettingRow title="Online shop" description="Show products on /shop. Off shows “Coming soon”. (Live)">
                <ShopSwitch initialOn={showProducts} />
              </SettingRow>
              <SettingRow title="Cart orders via WhatsApp" description="“Order on WhatsApp” button in the cart: customers send their cart as a WhatsApp message. (Live)">
                <StoreSwitch setting="whatsappCart" label="Cart orders via WhatsApp" />
              </SettingRow>
              <SettingRow title="Online payment" description="On: customers pay with Paystack at checkout. Off: they pay at pickup or on delivery, and you mark orders paid. (Live)">
                <StoreSwitch
                  setting="onlinePayment"
                  label="Online payment"
                  confirmOff="Turn off online payment? New shop orders will be pay at pickup / on delivery (no Paystack) until you turn it back on."
                />
              </SettingRow>
              <SettingRow title="Wishlist" description="♡ save-for-later on products, and the Wishlist links. (Live)">
                <StoreSwitch setting="wishlist" label="Wishlist" />
              </SettingRow>
              <SettingRow title="Training Academy" description="On: /academy shows the published courses from Admin → Academy. Off: “Coming soon”. (Live)">
                <StoreSwitch
                  setting="academy"
                  label="Training Academy"
                  confirmOff="Turn off the Academy page? /academy will show “Coming soon” until you turn it back on."
                />
              </SettingRow>
            </div>
          </Card>

          <Card title="Notifications">
            <div className="divide-y divide-ink/10">
              <SettingRow title="New order">
                <Toggle label="Notify on new order" defaultChecked />
              </SettingRow>
              <SettingRow title="Low stock">
                <Toggle label="Notify on low stock" defaultChecked />
              </SettingRow>
            </div>
          </Card>

          <Card title="Danger zone">
            <p className="text-xs text-ink/55">Put the whole website into maintenance mode. Customers see “We&rsquo;ll be back soon”; the admin keeps working. (Live)</p>
            <MaintenanceButton />
          </Card>
        </div>
      </div>
    </div>
  );
}
