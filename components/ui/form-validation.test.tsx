import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextField } from "./text-field";
import { FieldError, ValidatedForm } from "./form-validation";

afterEach(cleanup);

function Form({ action }: { action: (formData: FormData) => void }) {
  return (
    <ValidatedForm action={action}>
      <TextField label="email" name="email" type="email" required />
      <TextField label="contraseña" name="password" type="password" minLength={10} required />
      <label>
        <input type="checkbox" name="age_confirmed" required /> mayor
      </label>
      <FieldError name="age_confirmed" />
      <input type="submit" value="enviar" />
    </ValidatedForm>
  );
}

describe("ValidatedForm", () => {
  it("shows Spanish messages under each invalid field and doesn't call the action", () => {
    const action = vi.fn();
    render(<Form action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "enviar" }));
    expect(screen.getAllByText("completá este campo.")).toHaveLength(2);
    expect(screen.getByText("marcá esto para seguir.")).toBeInTheDocument();
    expect(screen.getByLabelText("email")).toHaveAttribute("aria-invalid", "true");
    expect(action).not.toHaveBeenCalled();
  });

  it("clears a field's message as soon as it changes", () => {
    render(<Form action={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "enviar" }));
    fireEvent.change(screen.getByLabelText("email"), { target: { value: "lucia@example.test" } });
    expect(screen.getAllByText("completá este campo.")).toHaveLength(1);
  });

  it("explains a malformed email in Spanish", () => {
    render(<Form action={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("email"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "enviar" }));
    expect(screen.getByText("ese email no parece válido.")).toBeInTheDocument();
  });
});
