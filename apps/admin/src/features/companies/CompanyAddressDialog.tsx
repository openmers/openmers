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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { Field, LocationFields } from "./CompanyAddressField"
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
      toast.success(address ? m.address_saved() : m.address_added())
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
        <FocusModalTitle>{address ? m.edit_address() : m.new_address()}</FocusModalTitle>
      </FocusModalHeader>
      <FocusModalBody className="flex flex-col gap-3">
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label={m.type()} htmlFor="company-address-type">
            <Select
              value={values.type}
              onValueChange={(value) => update("type", value as CompanyAddressType)}
            >
              <SelectTrigger id="company-address-type" aria-label={m.address_type()}>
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
          <Field label={m.label()} htmlFor="company-address-label" error={errors.label}>
            <Input
              id="company-address-label"
              value={values.label}
              placeholder={m.e_g_warehouse()}
              maxLength={50}
              aria-invalid={errors.label ? true : undefined}
              aria-describedby={errors.label ? "company-address-label-error" : undefined}
              onChange={(event) => update("label", event.currentTarget.value)}
            />
          </Field>
        </div>
        <Field
          label={m.contact_name()}
          htmlFor="company-address-contact"
          error={errors.contactName}
        >
          <Input
            id="company-address-contact"
            value={values.contactName}
            maxLength={100}
            aria-invalid={errors.contactName ? true : undefined}
            aria-describedby={errors.contactName ? "company-address-contact-error" : undefined}
            onChange={(event) => update("contactName", event.currentTarget.value)}
          />
        </Field>
        <Field
          label={m.address_line_1()}
          htmlFor="company-address-line1"
          error={errors.addressLine1}
        >
          <Input
            id="company-address-line1"
            value={values.addressLine1}
            maxLength={200}
            aria-invalid={errors.addressLine1 ? true : undefined}
            aria-describedby={errors.addressLine1 ? "company-address-line1-error" : undefined}
            onChange={(event) => update("addressLine1", event.currentTarget.value)}
          />
        </Field>
        <Field
          label={m.address_line_2()}
          htmlFor="company-address-line2"
          error={errors.addressLine2}
        >
          <Input
            id="company-address-line2"
            value={values.addressLine2}
            maxLength={200}
            aria-invalid={errors.addressLine2 ? true : undefined}
            aria-describedby={errors.addressLine2 ? "company-address-line2-error" : undefined}
            onChange={(event) => update("addressLine2", event.currentTarget.value)}
          />
        </Field>
        <LocationFields values={values} errors={errors} update={update} />
        <Field label={m.phone()} htmlFor="company-address-phone" error={errors.phone}>
          <Input
            id="company-address-phone"
            value={values.phone}
            placeholder="+14155550123"
            maxLength={16}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? "company-address-phone-error" : undefined}
            onChange={(event) => update("phone", event.currentTarget.value)}
          />
        </Field>
      </FocusModalBody>
      <FocusModalFooter>
        <FocusModalClose asChild>
          <Button type="button" variant="secondary" disabled={save.isPending}>
            {m.cancel()}
          </Button>
        </FocusModalClose>
        <Button type="button" isLoading={save.isPending} onClick={submit}>
          {m.save()}
        </Button>
      </FocusModalFooter>
    </>
  )
}
