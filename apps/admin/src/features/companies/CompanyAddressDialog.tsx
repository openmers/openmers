import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import {
  buildCompanyAddress,
  type CompanyAddress,
  type CompanyAddressErrors,
  type CompanyAddressFormValues,
  type CompanyAddressType,
  companyAddressTypeLabel,
  companyAddressTypes,
  emptyCompanyAddress,
  toCompanyAddressValues,
} from "./companyAddressesForm"
export function CompanyAddressDialog({
  companyId,
  address,
  onClose,
  onSaved,
}: {
  companyId: string
  address: CompanyAddress | "new" | null
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <FocusModal
      open={address !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <FocusModalContent>
        {address ? (
          <AddressForm
            key={address === "new" ? "new" : address.id}
            companyId={companyId}
            address={address === "new" ? null : address}
            onSaved={onSaved}
          />
        ) : null}
      </FocusModalContent>
    </FocusModal>
  )
}
function AddressForm({
  companyId,
  address,
  onSaved,
}: {
  companyId: string
  address: CompanyAddress | null
  onSaved: () => void
}) {
  const [values, setValues] = useState<CompanyAddressFormValues>(() =>
    address ? toCompanyAddressValues(address) : emptyCompanyAddress,
  )
  const [errors, setErrors] = useState<CompanyAddressErrors>({})

  function update<K extends keyof CompanyAddressFormValues>(
    key: K,
    value: CompanyAddressFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  const save = useMutation({
    mutationFn: () => {
      const { input } = buildCompanyAddress(values)
      return address
        ? rpc.admin.companies.updateAddress({ id: companyId, addressId: address.id, ...input })
        : rpc.admin.companies.addAddress({ id: companyId, ...input })
    },
    onSuccess: () => {
      toast.success(address ? "Address saved" : "Address added")
      onSaved()
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const found = buildCompanyAddress(values).errors
    setErrors(found)
    if (Object.keys(found).length > 0) return
    save.mutate()
  }

  return (
    <>
      <FocusModalHeader>
        <FocusModalTitle>{address ? "Edit address" : "New address"}</FocusModalTitle>
      </FocusModalHeader>
      <FocusModalBody className="flex flex-col gap-3">
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type" htmlFor="company-address-type">
            <Select
              value={values.type}
              onValueChange={(value) => update("type", value as CompanyAddressType)}
            >
              <SelectTrigger id="company-address-type" aria-label="Address type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {companyAddressTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {companyAddressTypeLabel[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Label" htmlFor="company-address-label" error={errors.label}>
            <Input
              id="company-address-label"
              value={values.label}
              placeholder="e.g. Warehouse"
              onChange={(event) => update("label", event.currentTarget.value)}
            />
          </Field>
        </div>
        <Field label="Contact name" htmlFor="company-address-contact" error={errors.contactName}>
          <Input
            id="company-address-contact"
            value={values.contactName}
            onChange={(event) => update("contactName", event.currentTarget.value)}
          />
        </Field>
        <Field label="Address line 1" htmlFor="company-address-line1" error={errors.addressLine1}>
          <Input
            id="company-address-line1"
            value={values.addressLine1}
            onChange={(event) => update("addressLine1", event.currentTarget.value)}
          />
        </Field>
        <Field label="Address line 2" htmlFor="company-address-line2" error={errors.addressLine2}>
          <Input
            id="company-address-line2"
            value={values.addressLine2}
            onChange={(event) => update("addressLine2", event.currentTarget.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" htmlFor="company-address-city" error={errors.city}>
            <Input
              id="company-address-city"
              value={values.city}
              onChange={(event) => update("city", event.currentTarget.value)}
            />
          </Field>
          <Field label="Country (ISO-2)" htmlFor="company-address-country" error={errors.country}>
            <Input
              id="company-address-country"
              value={values.country}
              maxLength={2}
              placeholder="e.g. TR"
              onChange={(event) => update("country", event.currentTarget.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Region" htmlFor="company-address-region" error={errors.region}>
            <Input
              id="company-address-region"
              value={values.region}
              onChange={(event) => update("region", event.currentTarget.value)}
            />
          </Field>
          <Field label="District" htmlFor="company-address-district" error={errors.district}>
            <Input
              id="company-address-district"
              value={values.district}
              onChange={(event) => update("district", event.currentTarget.value)}
            />
          </Field>
          <Field label="Postal code" htmlFor="company-address-postal" error={errors.postalCode}>
            <Input
              id="company-address-postal"
              value={values.postalCode}
              onChange={(event) => update("postalCode", event.currentTarget.value)}
            />
          </Field>
        </div>
        <Field label="Phone" htmlFor="company-address-phone" error={errors.phone}>
          <Input
            id="company-address-phone"
            value={values.phone}
            placeholder="+14155550123"
            onChange={(event) => update("phone", event.currentTarget.value)}
          />
        </Field>
      </FocusModalBody>
      <FocusModalFooter>
        <FocusModalClose asChild>
          <Button type="button" variant="secondary" disabled={save.isPending}>
            Cancel
          </Button>
        </FocusModalClose>
        <Button type="button" isLoading={save.isPending} onClick={submit}>
          Save
        </Button>
      </FocusModalFooter>
    </>
  )
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <span role="alert" className="txt-compact-xsmall text-fg-error">
          {error}
        </span>
      ) : null}
    </div>
  )
}
