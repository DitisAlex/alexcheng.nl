import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AiFillMail } from "react-icons/ai";
import { FaLinkedinIn, FaGithub, FaTelegramPlane } from "react-icons/fa";
import { HiInformationCircle } from "react-icons/hi";
import contactImg from "../public/assets/misc/contact.jpg";
import emailjs from "@emailjs/browser";
import ReCAPTCHA from "react-google-recaptcha";
import { useTheme } from "next-themes";
import { Alert } from "flowbite-react";

// --- Spam protection settings -------------------------------------------
// reCAPTCHA v2 ("I'm not a robot" checkbox). Only rendered when the site key
// is configured, so the form keeps working before reCAPTCHA is set up.
// EmailJS verifies the token server-side once "Enable reCAPTCHA V2
// verification" is switched on in the template settings.
const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";
// Submissions faster than this after the form appeared are treated as bots.
const MIN_FILL_TIME_MS = 3000;
// One message per browser per minute (enforced by the EmailJS SDK, stored in
// localStorage, so it survives reloads).
const SEND_COOLDOWN_MS = 60 * 1000;
const MAX_LINKS_IN_MESSAGE = 3;
const LIMITS = { name: 100, email: 254, subject: 150, message: 5000 };
const MIN_MESSAGE_LENGTH = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const validate = ({ name, email, subject, message }) => {
  if (!name || !email || !subject || !message) {
    return "Please fill in all fields.";
  }
  if (
    name.length > LIMITS.name ||
    email.length > LIMITS.email ||
    subject.length > LIMITS.subject ||
    message.length > LIMITS.message
  ) {
    return "One of the fields is too long.";
  }
  if (!EMAIL_PATTERN.test(email)) {
    return "Please enter a valid e-mail address.";
  }
  if (message.length < MIN_MESSAGE_LENGTH) {
    return "Your message is a bit short, could you add some more detail?";
  }
  const links = message.match(/https?:\/\/|www\./gi) || [];
  if (links.length > MAX_LINKS_IN_MESSAGE) {
    return "Your message contains too many links.";
  }
  return null;
};

const Contact = () => {
  const form = useRef();
  const recaptchaRef = useRef(null);
  const renderedAt = useRef(0);
  const { resolvedTheme } = useTheme();
  const [showAlert, setShowAlert] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    renderedAt.current = Date.now();
  }, []);

  const showError = (message) => {
    setShowAlert(false);
    setErrorMessage(message);
  };

  // Pretend everything went fine so bots get no signal to adapt to.
  const fakeSuccess = () => {
    form.current.reset();
    setErrorMessage("");
    setShowAlert(true);
  };

  const sendEmail = async (e) => {
    e.preventDefault();
    if (sending) return;

    const data = new FormData(form.current);
    const field = (key) => String(data.get(key) || "").trim();

    // Honeypot: invisible to people, bots tend to fill every field.
    if (field("website")) {
      fakeSuccess();
      return;
    }
    // Submitted faster than a person can fill in the form.
    const elapsed = Date.now() - renderedAt.current;
    if (!renderedAt.current || elapsed < MIN_FILL_TIME_MS) {
      fakeSuccess();
      return;
    }

    const params = {
      name: field("name"),
      email: field("email"),
      subject: field("subject"),
      message: field("message"),
    };
    const invalid = validate(params);
    if (invalid) {
      showError(invalid);
      return;
    }

    if (RECAPTCHA_SITE_KEY) {
      const token = recaptchaRef.current?.getValue();
      if (!token) {
        showError("Please confirm that you are not a robot.");
        return;
      }
      params["g-recaptcha-response"] = token;
    }

    const serviceId = process.env.NEXT_PUBLIC_SERVICE_ID;
    const templateId = process.env.NEXT_PUBLIC_TEMPLATE_ID;
    const publicKey = process.env.NEXT_PUBLIC_PUBLIC_KEY;
    if (!serviceId || !templateId || !publicKey) {
      showError("The contact form is not available right now.");
      return;
    }

    setSending(true);
    try {
      await emailjs.send(serviceId, templateId, params, {
        publicKey,
        blockHeadless: true,
        limitRate: { id: "contact-form", throttle: SEND_COOLDOWN_MS },
      });
      form.current.reset();
      setErrorMessage("");
      setShowAlert(true);
    } catch (error) {
      console.error(error);
      if (error?.status === 429) {
        showError(
          "You just sent a message. Please wait a minute before sending another one."
        );
      } else {
        showError("Something went wrong while sending the message.");
      }
    } finally {
      recaptchaRef.current?.reset();
      setSending(false);
    }
  };

  return (
    <div
      id="contact"
      className="max-w-[1240px] m-auto px-2 py-32 w-full lg:h-screen"
    >
      <p className="uppercase text-2xl tracking-widest text-[var(--color-primary)]">
        Contact
      </p>
      <h2 className="py-4">Wanna Talk?</h2>
      <div className="grid lg:grid-cols-5 gap-8 md:pb-8">
        <div className="col-span-3 lg:col-span-2 w-full h-full shadow-md shadow-gray-400 rounded-xl p-4">
          <div className="lg:p-4 h-full">
            <div>
              <Image
                src={contactImg}
                className="rounded-xl shadow-md"
                alt="Contact Me"
              />
            </div>
            <div>
              <h2 className="py-2">Alex Cheng</h2>
              <p className="uppercase tracking-widest text-[var(--color-primary)]">
                Web Developer
              </p>
              <p className="py-4">
                I am always open to new opportunities and experiences. Whether
                you have a interesting project idea or simply want to connect,
                feel free to reach out to me using the contact information
                provided below. I look forward to hearing from you!
              </p>
            </div>
            <div className="pt-8">
              <p className="uppercase tracking-widest text-[var(--color-primary)]">
                Lets stay in touch!
              </p>
              <div className="flex items-center justify-between p-4">
                <Link href="https://github.com/ditisalex">
                  <div className="rounded-full shadow-md shadow-gray-400 p-6 cursor-pointer hover:scale-110 ease-in duration-150">
                    <FaGithub size={25} />
                  </div>
                </Link>
                <Link href="https://www.linkedin.com/in/ditisalex/">
                  <div className="rounded-full shadow-md shadow-gray-400 p-6 cursor-pointer hover:scale-110 ease-in duration-150">
                    <FaLinkedinIn size={25} />
                  </div>
                </Link>
                <Link href="mailto:chengalex777@gmail.com">
                  <div className="rounded-full shadow-md shadow-gray-400 p-6 cursor-pointer hover:scale-110 ease-in duration-150">
                    <AiFillMail size={25} />
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="col-span-3 w-full h-auto shadow-md shadow-gray-400 rounded-xl lg:p-4">
          <div className="p-4">
            <div className="space-x-4 divide-x divide-gray-200 dark:divide-gray-700">
              <form ref={form} onSubmit={sendEmail}>
                {showAlert ? (
                  <Alert
                    color="info"
                    withBorderAccent={true}
                    icon={FaTelegramPlane}
                    onDismiss={() => setShowAlert(false)}
                  >
                    <span className="font-normal">
                      Message has successfully been sent.
                    </span>
                  </Alert>
                ) : null}
                {errorMessage ? (
                  <Alert
                    color="failure"
                    withBorderAccent={true}
                    icon={HiInformationCircle}
                    onDismiss={() => setErrorMessage("")}
                  >
                    <span className="font-normal">{errorMessage}</span>
                  </Alert>
                ) : null}
                {/* Honeypot: hidden from people and screen readers; bots that
                    fill it in are silently ignored. */}
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "-10000px",
                    width: "1px",
                    height: "1px",
                    overflow: "hidden",
                  }}
                >
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    defaultValue=""
                  />
                </div>
                <div className="grid md:grid-cols-2 gap-4 w-full py-2">
                  <div className="flex flex-col">
                    <label
                      htmlFor="contact-name"
                      className="uppercase tracking-widest first-letter:text-sm py-2"
                    >
                      Name
                    </label>
                    <input
                      id="contact-name"
                      className="border-2 rounded-lg p-3 flex border-gray-300 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-[var(--color-text-dark)] dark:placeholder-gray-500 focus:outline-none focus:border-[var(--color-primary)]"
                      type="text"
                      name="name"
                      autoComplete="name"
                      maxLength={LIMITS.name}
                      required
                    />
                  </div>
                  <div className="flex flex-col">
                    <label
                      htmlFor="contact-email"
                      className="uppercase tracking-widest text-sm py-2"
                    >
                      E-Mail
                    </label>
                    <input
                      id="contact-email"
                      className="border-2 rounded-lg p-3 flex border-gray-300 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-[var(--color-text-dark)] dark:placeholder-gray-500 focus:outline-none focus:border-[var(--color-primary)]"
                      type="email"
                      name="email"
                      autoComplete="email"
                      maxLength={LIMITS.email}
                      required
                    />
                  </div>
                </div>
                <div className="flex flex-col py-2">
                  <label
                    htmlFor="contact-subject"
                    className="uppercase tracking-widest text-sm py-2"
                  >
                    Subject
                  </label>
                  <input
                    id="contact-subject"
                    className="border-2 rounded-lg p-3 flex border-gray-300 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-[var(--color-text-dark)] dark:placeholder-gray-500 focus:outline-none focus:border-[var(--color-primary)]"
                    type="text"
                    name="subject"
                    maxLength={LIMITS.subject}
                    required
                  />
                </div>
                <div className="flex flex-col py-2">
                  <label
                    htmlFor="contact-message"
                    className="uppercase tracking-widest text-sm py-2"
                  >
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    className="border-2 rounded-lg p-3 border-gray-300 dark:border-gray-700 dark:bg-[#1b1b1b] dark:text-[var(--color-text-dark)] dark:placeholder-gray-500 focus:outline-none focus:border-[var(--color-primary)]"
                    rows="8"
                    name="message"
                    minLength={MIN_MESSAGE_LENGTH}
                    maxLength={LIMITS.message}
                    required
                  />
                </div>
                {RECAPTCHA_SITE_KEY ? (
                  <div className="pt-4">
                    <ReCAPTCHA
                      key={resolvedTheme === "dark" ? "dark" : "light"}
                      ref={recaptchaRef}
                      sitekey={RECAPTCHA_SITE_KEY}
                      theme={resolvedTheme === "dark" ? "dark" : "light"}
                    />
                  </div>
                ) : null}
                <button
                  type="submit"
                  disabled={sending}
                  className="uppercase tracking-widest w-full mt-8 p-4 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {sending ? "Sending..." : "Submit Message"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
